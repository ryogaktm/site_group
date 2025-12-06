<?php
// admin/config.php

// -------------------------------------------------------------------
// 設定・初期化
// -------------------------------------------------------------------

// 親ディレクトリ（site_group）をルートとする
$base_dir = realpath(__DIR__ . '/..');
$my_folder = basename(__DIR__);
$components_file = __DIR__ . '/components.json'; // コンポーネント保存用ファイル
$external_css_dir = $base_dir . '/rk_asset';
$external_css_file = $external_css_dir . '/css.css';

// 絶対パス(/から始まるリンク)の前に付与するプレフィックス
// 例: "../" にすると "/css/style.css" が "../css/style.css" になります
//$absolute_path_prefix = "";

// アクションの振り分け
$action = $_GET['action'] ?? 'list';
$file = $_GET['file'] ?? '';

// セキュリティ対策
// ファイルパスに '..' が含まれていたり、'/' から始まっている場合は拒否
if ($file && (strpos($file, '..') !== false || strpos($file, '/') === 0)) {
    die("Invalid path: アクセス権限がありません。");
}
