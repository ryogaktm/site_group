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
    $html = preg_replace('/<script[^>]*src="[^"]*admin\/js\/main\.js"[^>]*><\/script>/', '', $html); // ★追加
    $html = preg_replace('/<script[^>]*type="module"[^>]*src="[^"]*js\/main\.js"[^>]*><\/script>/', '', $html); // ★追加(念のため)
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

// 7. 削除
if ($action === 'delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $path = $_GET['file'];
    $target = "$base_dir/$path";
    $draft = "$target.draft";

    if (file_exists($target)) {
        @chmod($target, 0666); // 権限付与
        if (@unlink($target)) {
            if (file_exists($draft)) @unlink($draft);
            echo json_encode(['msg' => 'ファイルを削除しました']);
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
