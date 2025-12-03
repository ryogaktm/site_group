// admin/js/styles.js

// 表示モードごとのCSS定義
export const VIEW_MODES_CSS = {
    // PC (縮小モード) のみ
    pc: `
        html { background-color: #e0e0e0 !important; overflow: auto !important; height: 100%; }
        body {
            transform: scale(0.7) !important;
            transform-origin: top left !important;
            min-height: 153.85vh !important;
            background-color: white !important;
            box-shadow: 0 0 50px rgba(0, 0, 0, 0.1);
            transition: all 0.3s ease;
            width: 1400px !important;
            margin: 0 !important;
            margin-top: 39px !important;
        }
        body.sidebar-open { margin-left: 0 !important; }
    `
};

// 共通スタイル（z-index調整）
export const COMMON_CSS = `
    #editor-ui-layer { z-index: 2147483647 !important; }
`;