<?php
// admin/actions.php

// config.phpで設定された変数を前提とします

// -------------------------------------------------------------------
// アクション処理 (API・データ操作系)
// -------------------------------------------------------------------

// 1. 保存 (HTMLファイル)
if ($action === 'save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $path = $input['file'];
    $html = $input['html'];

    // 注入スクリプトとbaseタグ除去
    $html = preg_replace('/<script[^>]*src="[^"]*html2canvas[^"]*"[^>]*><\/script>/', '', $html);
    $html = preg_replace('/<script[^>]*src="[^"]*editor\.js"[^>]*><\/script>/', '', $html);
    $html = preg_replace('/<script[^>]*src="[^"]*admin\/js\/main\.js"[^>]*><\/script>/', '', $html);
    $html = preg_replace('/<script[^>]*type="module"[^>]*src="[^"]*js\/main\.js"[^>]*><\/script>/', '', $html);

    $html = preg_replace('/<script>window\.rk_css_path = .*?<\/script>/', '', $html);
    $html = preg_replace('/<base[^>]*>/i', '', $html);

    $draft_path = "$base_dir/$path.draft";

    // 【修正】権限チェックを削除し、強制的に書き込み権限を与える
    if (file_exists($draft_path)) {
        @chmod($draft_path, 0666);
    }

    // 書き込み実行
    if (file_put_contents($draft_path, $html) !== false) {
        header('Content-Type: application/json');
        echo json_encode(['msg' => '一時保存しました']);
    } else {
        header('HTTP/1.1 500 Internal Server Error');
        $e = error_get_last();
        echo json_encode(['msg' => '保存失敗: ' . ($e['message'] ?? '不明なエラー')]);
    }
    exit;
}

// ★追加: 外部CSS保存 (スマート更新機能付き)
if ($action === 'save_external_css' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $new_css = $input['css'] ?? '';

    // ディレクトリ作成
    if (!is_dir($external_css_dir)) {
        mkdir($external_css_dir, 0777, true);
    }

    $header_content = "@charset \"UTF-8\";\n\n/* 既存CSSを上書き */\n/* ここに記述したCSSは自動生成で消えません */\n\n\n";
    $delimiter = "/* 登録済CSS */";

    // 既存ファイルがある場合は、前半部分（手動編集エリア）を保持する
    if (file_exists($external_css_file)) {
        $current_content = file_get_contents($external_css_file);
        $parts = explode($delimiter, $current_content);
        if (count($parts) > 0) {
            $header_content = $parts[0]; // 区切り文字より前をキープ
        }
    }

    // 新しい内容を結合
    $final_content = $header_content . $delimiter . "\n" . $new_css;

    if (file_put_contents($external_css_file, $final_content) !== false) {
        @chmod($external_css_file, 0666);
        echo json_encode(['msg' => 'CSSファイルを更新しました']);
    } else {
        header('HTTP/1.1 500 Internal Server Error');
        echo json_encode(['msg' => 'CSSファイルの書き込みに失敗しました']);
    }
    exit;
}
// 2. 統合 (本番反映)
if ($action === 'merge' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $path = $_GET['file'];
    $original = "$base_dir/$path";
    $draft = "$base_dir/$path.draft";

    if (file_exists($draft)) {
        // 【修正】本番ファイルにも書き込み権限を与える
        if (file_exists($original)) {
            @chmod($original, 0666);
        }

        if (copy($draft, $original)) {
            unlink($draft);
            echo json_encode(['msg' => '本番ファイルに反映しました！']);
        } else {
            echo json_encode(['msg' => '書き込みエラー: 本番ファイルの上書きに失敗しました。']);
        }
    } else {
        echo json_encode(['msg' => 'ドラフトが見つかりません。先に「一時保存」をしてください。']);
    }
    exit;
}

// 3. 元に戻す
if ($action === 'revert' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $path = $_GET['file'];
    $draft = "$base_dir/$path.draft";
    if (file_exists($draft)) {
        unlink($draft);
        echo json_encode(['msg' => '変更を破棄しました']);
    } else {
        echo json_encode(['msg' => '変更データはありませんでした']);
    }
    exit;
}

// 7. 削除 (フォルダ対応版)
if ($action === 'delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $path = $_GET['file'];
    $target = "$base_dir/$path";

    // 再帰的に削除する関数
    function recursiveDelete($dir)
    {
        if (!file_exists($dir)) return true;
        if (!is_dir($dir)) return @unlink($dir);

        foreach (scandir($dir) as $item) {
            if ($item == '.' || $item == '..') continue;
            if (!recursiveDelete("$dir/$item")) return false;
        }
        return @rmdir($dir);
    }

    if (file_exists($target)) {
        // ドラフトがあれば先に削除
        $draft = "$target.draft";
        if (file_exists($draft)) @unlink($draft);

        if (recursiveDelete($target)) {
            echo json_encode(['msg' => '削除しました']);
        } else {
            header('HTTP/1.1 500 Internal Server Error');
            echo json_encode(['msg' => '削除に失敗しました']);
        }
    } else {
        echo json_encode(['msg' => 'ファイルが見つかりません']);
    }
    exit;
}

// 8. 複製
if ($action === 'duplicate' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $path = $_GET['file'];
    $target = "$base_dir/$path";

    if (file_exists($target)) {
        $info = pathinfo($target);
        $newPath = $info['dirname'] . '/' . $info['filename'] . '_copy.' . $info['extension'];

        $i = 1;
        while (file_exists($newPath)) {
            $newPath = $info['dirname'] . '/' . $info['filename'] . "_copy$i." . $info['extension'];
            $i++;
        }

        if (copy($target, $newPath)) {
            echo json_encode(['msg' => 'ファイルを複製しました']);
        } else {
            header('HTTP/1.1 500 Internal Server Error');
            echo json_encode(['msg' => '複製に失敗しました']);
        }
    } else {
        echo json_encode(['msg' => '元ファイルが見つかりません']);
    }
    exit;
}

// 9. リネーム
if ($action === 'rename' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $oldFile = $input['file'];
    $newName = $input['newName'];

    if (strpos($newName, '/') !== false || strpos($newName, '\\') !== false) {
        echo json_encode(['msg' => 'ファイル名にスラッシュは使えません']);
        exit;
    }

    $target = "$base_dir/$oldFile";
    $dir = dirname($target);
    $newTarget = "$dir/$newName";

    if (file_exists($newTarget)) {
        echo json_encode(['msg' => '同名のファイルが既に存在します']);
        exit;
    }

    if (rename($target, $newTarget)) {
        if (file_exists("$target.draft")) {
            rename("$target.draft", "$newTarget.draft");
        }
        echo json_encode(['msg' => 'ファイル名を変更しました']);
    } else {
        header('HTTP/1.1 500 Internal Server Error');
        echo json_encode(['msg' => '変更に失敗しました']);
    }
    exit;
}

// 10. コンポーネント読込
if ($action === 'load_components') {
    if (file_exists($components_file)) {
        header('Content-Type: application/json');
        readfile($components_file);
    } else {
        echo json_encode([]);
    }
    exit;
}

// 11. コンポーネント保存
if ($action === 'save_components' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $json = file_get_contents('php://input');

    // データ空チェック（サイズオーバー対策）
    if (empty($json)) {
        header('HTTP/1.1 413 Payload Too Large');
        echo json_encode(['msg' => 'データサイズが大きすぎて保存できませんでした。(php.iniのpost_max_sizeを確認してください)']);
        exit;
    }

    // JSONチェック
    if (json_decode($json) === null) {
        header('HTTP/1.1 400 Bad Request');
        echo json_encode(['msg' => '送信データが破損しています']);
        exit;
    }

    // 【修正】権限チェックを削除し、強制的に書き込み権限を与える
    if (file_exists($components_file)) {
        @chmod($components_file, 0666);
    }

    // 書き込み実行
    if (file_put_contents($components_file, $json) !== false) {
        echo json_encode(['msg' => 'コンポーネントを保存しました']);
    } else {
        header('HTTP/1.1 500 Internal Server Error');
        $e = error_get_last();
        echo json_encode(['msg' => 'ファイル書き込みに失敗しました: ' . ($e['message'] ?? '')]);
    }
    exit;
}


// 12. CSSデータ読込 (新規追加)
$css_data_file = __DIR__ . '/css_data.json';

if ($action === 'load_css_data') {
    if (file_exists($css_data_file)) {
        header('Content-Type: application/json');
        readfile($css_data_file);
    } else {
        echo json_encode([]);
    }
    exit;
}

// 13. CSSデータ保存 (新規追加)
if ($action === 'save_css_data' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $json = file_get_contents('php://input');

    if (empty($json) || json_decode($json) === null) {
        header('HTTP/1.1 400 Bad Request');
        echo json_encode(['msg' => 'データが不正です']);
        exit;
    }

    if (file_exists($css_data_file)) {
        @chmod($css_data_file, 0666);
    }

    if (file_put_contents($css_data_file, $json) !== false) {
        echo json_encode(['msg' => 'CSSデータを保存しました']);
    } else {
        header('HTTP/1.1 500 Internal Server Error');
        echo json_encode(['msg' => '保存に失敗しました']);
    }
    exit;
}

// 14. ZIPダウンロード
if ($action === 'download_zip') {
    $current_file = $_GET['file'] ?? '';

    if (!$current_file) {
        die("ファイルが指定されていません");
    }

    // パスを分解して、対象となるトップフォルダ（プロジェクトフォルダ）を特定
    // 例: "alpen/en/index.html" -> "alpen"
    $parts = explode('/', str_replace('\\', '/', $current_file));
    $top_folder_name = $parts[0];

    $target_dir = realpath("$base_dir/$top_folder_name");

    // もしルート直下のファイルだった場合（フォルダではない場合）、ルート全体を対象にする
    if (!is_dir($target_dir)) {
        $target_dir = $base_dir;
        $zip_filename = 'website_root.zip';
        $root_mode = true;
    } else {
        $zip_filename = $top_folder_name . '.zip';
        $root_mode = false;
    }

    // ZIP作成準備
    $zip_tmp_file = tempnam(sys_get_temp_dir(), 'zip');
    $zip = new ZipArchive();

    if ($zip->open($zip_tmp_file, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
        die("ZIPの作成に失敗しました");
    }

    // 再帰的にディレクトリを探索
    $files = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($target_dir, RecursiveDirectoryIterator::SKIP_DOTS),
        RecursiveIteratorIterator::LEAVES_ONLY
    );

    foreach ($files as $file) {
        $filePath = $file->getRealPath();

        // 相対パスを取得（ZIP内の構造用）
        // root_modeの場合は base_dir から、個別フォルダの場合はその親ディレクトリからのパスにする
        if ($root_mode) {
            $relativePath = substr($filePath, strlen($base_dir) + 1);
        } else {
            // target_dir (例: .../alpen) の親 (.../site_group) からの相対パスにしてフォルダごと入れる
            // もしフォルダの中身だけを直下に入れたい場合はここを調整
            // ここでは「フォルダごと」ZIPにするため、親ディレクトリを基準にします
            $parent_dir = dirname($target_dir);
            $relativePath = substr($filePath, strlen($parent_dir) + 1);
        }

        $relativePath = str_replace('\\', '/', $relativePath);

        // --- 除外設定 ---

        // 1. adminフォルダ（自分自身）は除外
        if (strpos($relativePath, $my_folder . '/') === 0) continue;

        // 2. ドラフトファイル (.draft) は除外
        if (strpos($filePath, '.draft') !== false) continue;

        // 3. コンポーネントデータなどは除外（必要に応じて）
        if (strpos($relativePath, 'components.json') !== false) continue;
        if (strpos($relativePath, 'css_data.json') !== false) continue;

        // ----------------

        if (!$file->isDir()) {
            $zip->addFile($filePath, $relativePath);
        }
    }

    $zip->close();

    // ダウンロードヘッダー送信
    if (file_exists($zip_tmp_file)) {
        header('Content-Type: application/zip');
        header('Content-Disposition: attachment; filename="' . $zip_filename . '"');
        header('Content-Length: ' . filesize($zip_tmp_file));
        header('Pragma: no-cache');
        readfile($zip_tmp_file);
        unlink($zip_tmp_file); // 一時ファイル削除
        exit;
    } else {
        die("ZIPファイルの生成エラー");
    }
}


// 15. ファイルアップロード (D&D用) + ZIP自動解凍
if ($action === 'upload_file' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $target_dir_rel = $_POST['dir'] ?? '';

    // パスチェック
    if (strpos($target_dir_rel, '..') !== false) {
        header('HTTP/1.1 400 Bad Request');
        echo json_encode(['msg' => '不正なパスです']);
        exit;
    }

    $target_dir = realpath("$base_dir/$target_dir_rel");

    // ディレクトリの存在と安全性の確認
    if (!$target_dir || strpos($target_dir, $base_dir) !== 0 || !is_dir($target_dir)) {
        header('HTTP/1.1 400 Bad Request');
        echo json_encode(['msg' => 'アップロード先フォルダが見つかりません']);
        exit;
    }

    $uploaded_count = 0;
    $errors = [];
    $messages = [];

    // 複数ファイル対応
    if (isset($_FILES['files'])) {
        $files = $_FILES['files'];
        $count = count($files['name']);

        for ($i = 0; $i < $count; $i++) {
            if ($files['error'][$i] === UPLOAD_ERR_OK) {
                $name = basename($files['name'][$i]);
                $destination = "$target_dir/$name";

                if (move_uploaded_file($files['tmp_name'][$i], $destination)) {
                    @chmod($destination, 0666);

                    // --- ★ZIP自動解凍ロジック ---
                    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
                    if ($ext === 'zip') {
                        $zip = new ZipArchive;
                        if ($zip->open($destination) === TRUE) {
                            // その場に展開
                            if ($zip->extractTo($target_dir)) {
                                $messages[] = "📦 $name を展開しました";
                                $zip->close();
                                // 元のZIPファイルは削除（問答無用で展開するため）
                                unlink($destination);
                            } else {
                                $errors[] = "$name の展開に失敗";
                                $zip->close();
                            }
                        } else {
                            $errors[] = "$name を開けませんでした";
                        }
                    }
                    // --------------------------

                    $uploaded_count++;
                } else {
                    $errors[] = "$name の移動に失敗";
                }
            } else {
                $errors[] = "{$files['name'][$i]} のアップロードエラー";
            }
        }
    }

    if ($uploaded_count > 0) {
        // メッセージを整形
        $msg = "$uploaded_count 個のファイルをアップロードしました。";
        if (!empty($messages)) {
            $msg .= "\n" . implode("\n", $messages);
        }
        echo json_encode(['msg' => $msg]);
    } else {
        header('HTTP/1.1 500 Internal Server Error');
        echo json_encode(['msg' => 'アップロードに失敗しました: ' . implode(", ", $errors)]);
    }
    exit;
}

// 16. サイト内ファイルツリー取得 (FTP風表示用)
if ($action === 'get_file_tree') {
    $current_file = $_GET['file'] ?? '';

    // 対象となるトップフォルダを特定 (ZIPと同じロジック)
    if ($current_file) {
        $parts = explode('/', str_replace('\\', '/', $current_file));
        $top_folder_name = $parts[0];
        $target_dir = realpath("$base_dir/$top_folder_name");

        // ルート直下のファイルなら全体を対象、そうでなければそのフォルダのみ
        if (!is_dir($target_dir)) {
            $target_dir = $base_dir;
        }
    } else {
        $target_dir = $base_dir;
    }

    // 再帰的にスキャンする関数
    function scanDirRecursive($dir, $base_dir, $my_folder)
    {
        $items = [];
        $files = scandir($dir);

        // フォルダ優先でソート
        $dirs = [];
        $others = [];
        foreach ($files as $f) {
            if ($f === '.' || $f === '..') continue;
            if (is_dir("$dir/$f")) $dirs[] = $f;
            else $others[] = $f;
        }
        natcasesort($dirs);
        natcasesort($others);
        $sorted = array_merge($dirs, $others);

        foreach ($sorted as $item) {
            $path = "$dir/$item";
            $relativePath = substr($path, strlen($base_dir) + 1);
            $relativePath = str_replace('\\', '/', $relativePath);

            // 除外設定
            if (strpos($relativePath, $my_folder . '/') === 0 || $relativePath === $my_folder) continue; // admin
            if (strpos($item, '.draft') !== false) continue; // draft
            if (strpos($item, '.') === 0) continue; // 隠しファイル
            if ($item === 'components.json' || $item === 'css_data.json') continue;

            $isDir = is_dir($path);
            $node = [
                'name' => $item,
                'path' => $relativePath,
                'type' => $isDir ? 'folder' : 'file',
                'size' => $isDir ? '-' : round(filesize($path) / 1024, 2) . ' KB',
                'date' => date('Y/m/d H:i', filemtime($path)),
                'children' => $isDir ? scanDirRecursive($path, $base_dir, $my_folder) : []
            ];

            // 編集可能かどうかのフラグ
            $ext = strtolower(pathinfo($item, PATHINFO_EXTENSION));
            $node['editable'] = ($ext === 'html' || $ext === 'php');

            $items[] = $node;
        }
        return $items;
    }

    header('Content-Type: application/json');
    echo json_encode(scanDirRecursive($target_dir, $base_dir, $my_folder));
    exit;
}

// 17. コンポーネントサムネイル画像保存 (Base64からファイルへ)
if ($action === 'save_component_image' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $base64_data = $input['data'] ?? '';
    $comp_id = $input['id'] ?? '';

    // サムネイル保存用ディレクトリ (adminフォルダ内)
    $thumbs_dir = __DIR__ . '/comp_thumbs';
    if (!is_dir($thumbs_dir)) {
        mkdir($thumbs_dir, 0777, true);
    }

    // Base64からPNGデータを抽出
    if (preg_match('/^data:image\/png;base64,(.*)$/', $base64_data, $matches)) {
        $data = base64_decode($matches[1]);
        $filename = "comp_{$comp_id}.png";
        $filepath = "$thumbs_dir/$filename";

        if (file_put_contents($filepath, $data)) {
            @chmod($filepath, 0666);
            // サーバーからの相対パスを返す (components.jsonに保存するため)
            $relativePath = "comp_thumbs/$filename";
            echo json_encode(['msg' => 'サムネイルを保存しました', 'url' => $relativePath]);
        } else {
            header('HTTP/1.1 500 Internal Server Error');
            echo json_encode(['msg' => 'ファイルの書き込みに失敗しました']);
        }
    } else {
        header('HTTP/1.1 400 Bad Request');
        echo json_encode(['msg' => '不正なBase64データです']);
    }
    exit;
}
