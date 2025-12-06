<?php
// admin/index.php
// 1. 設定の読み込み
require_once __DIR__ . '/config.php';

// 2. APIアクションの実行
// (save, delete, renameなどが該当すればここで実行してexitします)
require_once __DIR__ . '/actions.php';

// -------------------------------------------------------------------
// 表示系アクション (View, Diff, List)
// -------------------------------------------------------------------

// 4. 閲覧 (Iframe内表示)
if ($action === 'view') {

    // キャッシュ無効化ヘッダー
    header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");
    header("Cache-Control: post-check=0, pre-check=0", false);
    header("Pragma: no-cache");

    // ファイルパスの定義
    $original = "$base_dir/$file";
    $draft = "$original.draft";
    $target = file_exists($draft) ? $draft : $original;

    // ファイル読み込み処理
    if (file_exists($target)) {
        $content = file_get_contents($target);

        // --- ★階層判定とリンク書き換え処理 ---

        // 1. パスをスラッシュで分解し、配列にする
        $path_parts = explode('/', str_replace('\\', '/', $file));

        // 2. 配列から空文字('')やカレントディレクトリ('.')を取り除く
        // これにより "./en//index.html" のようなパスも ["en", "index.html"] に正規化されます
        $path_parts = array_filter($path_parts, function ($p) {
            return $p !== '' && $p !== '.';
        });

        // 3. 階層の深さを計算（要素数 - 1 がディレクトリの深さ）
        // 例: ["index.html"] (1個) -> 1 - 1 = 0 (ルート)
        // 例: ["en", "index.html"] (2個) -> 2 - 1 = 1 (1階層下)
        $depth = count($path_parts) - 1;

        // 4. プレフィックスの決定
        if ($depth <= 0) {
            // ルート直下の場合 (depth 0)
            // href="/asset" -> href="asset" (何もつけない)
            $auto_prefix = "";
        } else {
            // サブディレクトリの場合 (depth 1以上)
            // href="/asset" -> href="../asset"
            $auto_prefix = str_repeat("../", $depth);
        }

        // 絶対パス(/から始まるリンク)を相対パスに置換
        $pattern = '/(href|src|srcset)\s*=\s*(["\'])\/(?!\/)/i';
        $replacement = '$1=$2' . $auto_prefix;
        $content = preg_replace($pattern, $replacement, $content);
        // ------------------------------------

        $dir_path = dirname($file);
        $dir_path = str_replace('\\', '/', $dir_path);
        $base_href = "../" . ($dir_path === '.' ? '' : $dir_path . "/");

        $protocol = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? "https" : "http";
        $host = $_SERVER['HTTP_HOST'];
        $current_dir = dirname($_SERVER['PHP_SELF']);

        $js_path = $current_dir . '/js/main.js';
        $editor_js_url = "$protocol://$host$js_path";
        $html2canvas_url = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";

        // Baseタグ注入
        if (stripos($content, '<head') !== false) {
            $content = preg_replace('/(<head[^>]*>)/i', '$1' . "\n<base href=\"$base_href\">", $content, 1);
        } else {
            $content = "<base href=\"$base_href\">" . $content;
        }

        // ★追加: CSSファイルの相対パスをJSに渡す
        $css_rel_path = $auto_prefix . 'rk_asset/css.css';

        // Script注入
        $script_tags = "<script>window.rk_css_path = '$css_rel_path';</script>\n";
        $script_tags .= "<script src=\"$html2canvas_url\"></script>\n<script src=\"$editor_js_url\" type=\"module\"></script>";

        if (strpos($content, '</body>') !== false) {
            $content = str_replace('</body>', $script_tags . '</body>', $content);
        } else {
            $content .= $script_tags;
        }
        echo $content;
    } else {
        echo "File not found.";
    }
    exit;
}

// 5. 差分
if ($action === 'diff') {
    $original_path = "$base_dir/$file";
    $draft_path = "$base_dir/$file.draft";
    $original = file_exists($original_path) ? file_get_contents($original_path) : '';
    $draft = file_exists($draft_path) ? file_get_contents($draft_path) : '';

    echo "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Diff</title>";
    echo "<style>body{font-family:monospace; padding:20px;} .col{width:48%; float:left; margin-right:2%; border:1px solid #ccc; padding:10px; overflow:auto;} h3{margin:0 0 10px 0;}</style>";
    echo "</head><body><h2>差分チェック: " . htmlspecialchars($file) . "</h2>";
    echo "<div class='col'><h3 style='background:#eee'>Original</h3><pre>" . htmlspecialchars($original) . "</pre></div>";
    echo "<div class='col'><h3 style='background:#dff'>Draft</h3><pre>" . htmlspecialchars($draft) . "</pre></div>";
    echo "</body></html>";
    exit;
}

// 6. ファイル一覧取得とメイン画面レンダリング
function renderTree($dir, $base, $currentFile, $my_folder)
{
    $items = scandir($dir);
    usort($items, function ($a, $b) use ($dir) {
        $isDirA = is_dir("$dir/$a");
        $isDirB = is_dir("$dir/$b");
        if ($isDirA === $isDirB) return strcasecmp($a, $b);
        return $isDirA ? -1 : 1;
    });

    $html = '';
    $hasVisibleContent = false;
    $hasAnyContent = false;

    foreach ($items as $item) {
        if ($item === '.' || $item === '..') continue;
        if (strpos($item, '.') === 0) continue;
        if ($item === $my_folder && realpath($dir) === $base) continue;

        $path = "$dir/$item";
        $rel_path = substr($path, strlen($base) + 1);
        $rel_path = str_replace('\\', '/', $rel_path);

        if (strpos($item, '.draft') !== false) continue;
        if ($item === 'components.json' || $item === 'css_data.json') continue;

        $isDir = is_dir($path);

        // 更新日時を取得
        $mtime = date('Y/m/d H:i', filemtime($path));
        $dateHtml = '<span class="file-mod-time">' . $mtime . '</span>';

        // 右クリックメニュー用の属性
        $menuAttr = 'oncontextmenu="showFileMenu(event, \'' . htmlspecialchars($rel_path) . '\', \'' . htmlspecialchars($item) . '\'); return false;"';

        if ($isDir) {
            list($subHtml, $subVisible, $subAny) = renderTree($path, $base, $currentFile, $my_folder);

            if ($subAny) {
                $hasAnyContent = true;
                if ($subVisible) $hasVisibleContent = true;
                $folderClass = $subVisible ? '' : 'hidden-item';
                $isOpen = ($currentFile && strpos($currentFile, $rel_path . '/') === 0);
                $activeClass = $isOpen ? 'active' : '';
                $caretClass = $isOpen ? 'caret-down' : '';

                $html .= '<li class="folder ' . $folderClass . '">';
                // ★修正: フォルダにも右クリックメニューと日付を追加
                $html .= '<span class="folder-name ' . $caretClass . ' droppable-folder" data-path="' . htmlspecialchars($rel_path) . '" onclick="toggleFolder(this)" ' . $menuAttr . '>📁 ' . htmlspecialchars($item) . $dateHtml . '</span>';
                $html .= '<ul class="nested ' . $activeClass . '">';
                $html .= $subHtml;
                $html .= '</ul>';
                $html .= '</li>';
            }
        } else {
            $ext = strtolower(pathinfo($item, PATHINFO_EXTENSION));
            $isEditable = ($ext === 'html' || $ext === 'php');

            $hasAnyContent = true;
            if ($isEditable) $hasVisibleContent = true;
            $fileClass = $isEditable ? 'file' : 'file hidden-item';

            // このファイルの親フォルダを計算
            $parentDir = dirname($rel_path);
            $parentDir = str_replace('\\', '/', $parentDir); // Windows対策

            // D&D受け付け用のクラスと属性を準備
            // (droppable-folderクラスをつけることで、JSが自動的にドロップ対象として認識します)
            $dropClass = ' droppable-folder ';
            $dropData = ' data-path="' . htmlspecialchars($parentDir) . '" ';

            $html .= '<li class="' . $fileClass . '">';
            if ($isEditable) {
                $activeClass = ($rel_path === $currentFile) ? 'selected' : '';
                // 日付を追加
                $html .= '<a href="?action=editor&file=' . urlencode($rel_path) . '" class="' . $activeClass . $dropClass . '" ' . $menuAttr . $dropData . '>';
                $html .= '📄 ' . htmlspecialchars($item) . $dateHtml;
                $html .= '</a>';
            } else {
                // 編集不可ファイルにも右クリックと日付を追加
                $html .= '<span class="file-name-readonly' . $dropClass . '" ' . $menuAttr . $dropData . '>📄 ' . htmlspecialchars($item) . $dateHtml . '</span>';
            }
            $html .= '</li>';
        }
    }
    return [$html, $hasVisibleContent, $hasAnyContent];
}

// ツリー部分だけを返すアクション
if ($action === 'reload_tree') {
    list($html, $visible, $any) = renderTree($base_dir, $base_dir, $file, $my_folder);
    echo $html;
    exit;
}

// ツリー生成実行
list($treeHtml, $hasRootContent) = renderTree($base_dir, $base_dir, $file, $my_folder);
?>
<!DOCTYPE html>
<html lang="ja">

<head>
    <meta charset="UTF-8">
    <title>Webサイト簡単修正ツール</title>
    <link rel="stylesheet" href="style.css">

</head>

<body>

    <div id="sidebar">
        <div class="sidebar-header">
            <h2>サイト修正ツール</h2>
            <label class="file-filter">
                <input type="checkbox" id="toggle-all-files" onchange="toggleFileView(this)">
                すべてのファイルを表示
            </label>
        </div>
        <div id="file-list-container">
            <ul class="file-tree" id="file-tree-root">
                <?php echo $treeHtml; ?>
            </ul>
        </div>
    </div>

    <div id="main">
        <?php if ($action === 'editor' && $file): ?>
            <div id="toolbar">
                <span id="file-name-display">編集: <?= htmlspecialchars($file) ?></span>
                <button class="btn-preview" onclick="openPreview()">👁️ プレビュー</button>
                <button class="btn-save" onclick="saveChanges()">💾 一時保存</button>
                <button class="btn-diff" onclick="showDiff()">🔍 差分チェック</button>
                <button class="btn-merge" onclick="doMerge()">✅ 完了(反映)</button>
                <button class="btn-zip" onclick="downloadZip()">📦 ZIP DL</button>
                <button class="btn-revert" onclick="doRevert()">↩️ 元に戻す</button>
            </div>
            <iframe id="editor-frame" src="?action=view&file=<?= urlencode($file) ?>"></iframe>
        <?php else: ?>
            <div class="welcome-msg">
                <p>左のメニューから修正したいページを選択してください。</p>
            </div>
        <?php endif; ?>
    </div>

    <div id="context-menu" class="context-menu">
        <ul>
            <li><a href="#" onclick="menuDuplicate()">📄 複製する</a></li>
            <li><a href="#" onclick="menuRename()">✏️ 名前を変更</a></li>
            <li><a href="#" onclick="menuDelete()" style="color:red;">🗑️ 削除する</a></li>
        </ul>
    </div>

    <script>
        // PHP変数をJSに渡すための設定
        window.appConfig = {
            currentFile: "<?= htmlspecialchars($file) ?>"
        };
    </script>
    <script src="js/dashboard.js?v=<?= time() ?>"></script>
</body>

</html>