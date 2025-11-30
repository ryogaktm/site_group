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
        $depth = count($path_parts) - 2;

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
        // Script注入
        // ★ type="module" を忘れずにつけてください
        $script_tags = "<script src=\"$html2canvas_url\"></script>\n<script src=\"$editor_js_url\" type=\"module\"></script>";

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
    // フォルダ優先でソート
    usort($items, function ($a, $b) use ($dir) {
        $isDirA = is_dir("$dir/$a");
        $isDirB = is_dir("$dir/$b");
        if ($isDirA === $isDirB) return strcasecmp($a, $b);
        return $isDirA ? -1 : 1;
    });

    $html = '';

    // フォルダ内に「表示すべき項目」が1つでもあるかどうかのフラグ
    // (これがfalseなら、そのフォルダ自体を隠す)
    $hasVisibleContent = false;
    // 「隠しファイルを含めて」中身があるかどうかのフラグ
    $hasAnyContent = false;

    foreach ($items as $item) {
        if ($item === '.' || $item === '..') continue;
        if (strpos($item, '.') === 0) continue; // .DS_Storeなどは除外
        if ($item === $my_folder && realpath($dir) === $base) continue; // adminフォルダ除外

        $path = "$dir/$item";
        $rel_path = substr($path, strlen($base) + 1);
        $rel_path = str_replace('\\', '/', $rel_path);

        // .draftファイルや設定ファイルは常に完全除外（リストに出さない）
        if (strpos($item, '.draft') !== false) continue;
        if ($item === 'components.json' || $item === 'css_data.json') continue;

        $isDir = is_dir($path);

        // --- 判定ロジック ---
        if ($isDir) {
            // フォルダの場合: 再帰呼び出し
            list($subHtml, $subVisible, $subAny) = renderTree($path, $base, $currentFile, $my_folder);

            if ($subAny) { // 何か中身があれば出力処理へ
                $hasAnyContent = true;
                if ($subVisible) $hasVisibleContent = true;

                // 普段は見せないフォルダ（中身が画像だけの場合など）なら hidden-item をつける
                $folderClass = $subVisible ? '' : 'hidden-item';

                $isOpen = ($currentFile && strpos($currentFile, $rel_path . '/') === 0);
                $activeClass = $isOpen ? 'active' : '';
                $caretClass = $isOpen ? 'caret-down' : '';

                $html .= '<li class="folder ' . $folderClass . '">';
                $html .= '<span class="folder-name ' . $caretClass . ' droppable-folder" data-path="' . htmlspecialchars($rel_path) . '" onclick="toggleFolder(this)">📁 ' . htmlspecialchars($item) . '</span>';
                $html .= '<ul class="nested ' . $activeClass . '">';
                $html .= $subHtml;
                $html .= '</ul>';
                $html .= '</li>';
            }
        } else {
            // ファイルの場合
            $ext = strtolower(pathinfo($item, PATHINFO_EXTENSION));
            $isEditable = ($ext === 'html' || $ext === 'php');

            $hasAnyContent = true;
            if ($isEditable) $hasVisibleContent = true;

            // 編集不可ファイルは hidden-item クラスをつける
            $fileClass = $isEditable ? 'file' : 'file hidden-item';

            $html .= '<li class="' . $fileClass . '">';

            if ($isEditable) {
                // 編集可能なファイル
                $activeClass = ($rel_path === $currentFile) ? 'selected' : '';
                $html .= '<a href="?action=editor&file=' . urlencode($rel_path) . '" class="' . $activeClass . '" oncontextmenu="showFileMenu(event, \'' . htmlspecialchars($rel_path) . '\', \'' . htmlspecialchars($item) . '\'); return false;">';
                $html .= '📄 ' . htmlspecialchars($item);
                $html .= '</a>';
            } else {
                // 画像などのファイル（クリック不可、または別タブ表示など）
                // ここではシンプルにテキスト表示のみにします
                $html .= '<span class="file-name-readonly">📄 ' . htmlspecialchars($item) . '</span>';
            }
            $html .= '</li>';
        }
    }
    return [$html, $hasVisibleContent, $hasAnyContent];
}

// ツリー生成実行 (戻り値の個数が変わったので受け取り側も修正)
list($treeHtml, $rootVisible, $rootAny) = renderTree($base_dir, $base_dir, $file, $my_folder);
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
        const currentFile = "<?= htmlspecialchars($file) ?>";
        const iframe = document.getElementById('editor-frame');

        let menuTargetFile = "";
        let menuTargetName = "";
        const contextMenu = document.getElementById('context-menu');

        function toggleFolder(element) {
            element.classList.toggle("caret-down");
            const nested = element.nextElementSibling;
            if (nested) nested.classList.toggle("active");
        }

        // 1 --- ファイル表示切り替え--- 
        function toggleFileView(checkbox) {
            const treeRoot = document.getElementById('file-tree-root');
            if (checkbox.checked) {
                treeRoot.classList.add('show-all');
            } else {
                treeRoot.classList.remove('show-all');
            }
        }

        function showFileMenu(e, filePath, fileName) {
            e.preventDefault();
            menuTargetFile = filePath;
            menuTargetName = fileName;
            contextMenu.style.top = e.clientY + 'px';
            contextMenu.style.left = e.clientX + 'px';
            contextMenu.style.display = 'block';
        }

        document.addEventListener('click', function(e) {
            if (!contextMenu.contains(e.target)) {
                contextMenu.style.display = 'none';
            }
        });

        async function menuDuplicate() {
            if (!confirm(`${menuTargetName} を複製しますか？`)) return;
            try {
                const res = await fetch(`?action=duplicate&file=${encodeURIComponent(menuTargetFile)}`, {
                    method: 'POST'
                });
                const data = await res.json();
                alert(data.msg);
                location.reload();
            } catch (e) {
                alert('エラーが発生しました');
            }
        }



        async function menuRename() {
            const newName = prompt("新しいファイル名を入力してください:", menuTargetName);
            if (!newName || newName === menuTargetName) return;
            try {
                const res = await fetch(`?action=rename`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        file: menuTargetFile,
                        newName: newName
                    })
                });
                const data = await res.json();
                alert(data.msg);
                if (data.msg.includes('変更しました')) location.reload();
            } catch (e) {
                alert('エラーが発生しました');
            }
        }

        async function menuDelete() {
            if (!confirm(`本当に ${menuTargetName} を削除しますか？\nこの操作は元に戻せません。`)) return;
            try {
                const res = await fetch(`?action=delete&file=${encodeURIComponent(menuTargetFile)}`, {
                    method: 'POST'
                });
                const data = await res.json();
                alert(data.msg);
                location.href = "?";
            } catch (e) {
                alert('エラーが発生しました');
            }
        }

        //--- 2 --- プレビュー（別タブで実際のファイルを開く）
        function openPreview() {
            // 現在のファイルパス (例: "index.html" や "company/about.html")
            // adminフォルダから見た相対パス "../" を連結する
            const url = '../' + currentFile;
            window.open(url, '_blank');
        }

        // --- 3 --- --- ZIPダウンロード処理--- 
        function downloadZip() {
            if (!confirm("現在編集中のサイトフォルダを丸ごとZIPでダウンロードしますか？\n（adminフォルダや一時ファイルは除外されます）")) return;

            // アクションを呼び出す（ファイルダウンロードなのでwindow.location.hrefを使用）
            window.location.href = '?action=download_zip&file=' + encodeURIComponent(currentFile);
        }

        // 保存処理
        async function saveChanges() {
            if (!iframe) return;

            let htmlContent;
            try {
                if (typeof iframe.contentWindow.saveContent === 'function') {
                    htmlContent = iframe.contentWindow.saveContent();
                } else {
                    console.warn("saveContent function not found in iframe. Using fallback.");
                    htmlContent = iframe.contentDocument.documentElement.outerHTML;
                }
            } catch (e) {
                console.error(e);
                alert("編集内容の取得に失敗しました。\n" + e.message);
                return;
            }

            const btn = document.querySelector('.btn-save');
            btn.innerText = "保存中...";
            btn.disabled = true;

            try {
                const res = await fetch('?action=save', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        file: currentFile,
                        html: htmlContent
                    })
                });

                if (!res.ok) {
                    const errData = await res.json().catch(() => ({
                        msg: res.statusText
                    }));
                    throw new Error(errData.msg || res.statusText);
                }

                const data = await res.json();
                alert(data.msg);
                iframe.contentWindow.location.reload();
            } catch (err) {
                alert("保存に失敗しました。\n" + err.message);
            } finally {
                btn.innerText = "💾 一時保存";
                btn.disabled = false;
            }
        }

        function showDiff() {
            window.open(`?action=diff&file=${encodeURIComponent(currentFile)}`, '_blank');
        }

        async function doMerge() {
            if (!confirm("本番ファイルに上書きしますか？")) return;
            try {
                const res = await fetch(`?action=merge&file=${encodeURIComponent(currentFile)}`, {
                    method: 'POST'
                });
                const data = await res.json();
                alert(data.msg);
                iframe.contentWindow.location.reload();
            } catch (err) {
                alert("処理に失敗しました。");
            }
        }

        async function doRevert() {
            if (!confirm("作業内容を破棄して元に戻しますか？")) return;
            try {
                const res = await fetch(`?action=revert&file=${encodeURIComponent(currentFile)}`, {
                    method: 'POST'
                });
                const data = await res.json();
                alert(data.msg);
                iframe.contentWindow.location.reload();
            } catch (err) {
                alert("処理に失敗しました。");
            }
        }


        // --- --- 4 --- フォルダへのD&Dアップロード機能 ---
        // イベントリスナーを設定
        document.querySelectorAll('.droppable-folder').forEach(el => {
            el.addEventListener('dragover', handleDragOver);
            el.addEventListener('dragleave', handleDragLeave);
            el.addEventListener('drop', handleDrop);
        });

        function handleDragOver(e) {
            e.preventDefault();
            e.stopPropagation();
            // ドラッグ中の見た目変更
            this.classList.add('drag-over');
        }

        function handleDragLeave(e) {
            e.preventDefault();
            e.stopPropagation();
            this.classList.remove('drag-over');
        }

        async function handleDrop(e) {
            e.preventDefault();
            e.stopPropagation();
            this.classList.remove('drag-over');

            const files = e.dataTransfer.files;
            if (files.length === 0) return;

            const folderPath = this.getAttribute('data-path');
            if (!confirm(`"${folderPath}" フォルダに ${files.length} 個のファイルをアップロードしますか？`)) return;

            const formData = new FormData();
            formData.append('dir', folderPath);

            for (let i = 0; i < files.length; i++) {
                formData.append('files[]', files[i]);
            }

            try {
                // アップロード中は少し待機表示
                this.innerText += " ⏳";

                const res = await fetch('?action=upload_file', {
                    method: 'POST',
                    body: formData
                });

                const data = await res.json();

                if (res.ok) {
                    alert(data.msg);
                    location.reload(); // リスト更新のためリロード
                } else {
                    alert("エラー: " + data.msg);
                    location.reload(); // 表示を元に戻すため
                }
            } catch (err) {
                alert("アップロード中にエラーが発生しました");
                console.error(err);
                location.reload();
            }
        }
    </script>
</body>

</html>