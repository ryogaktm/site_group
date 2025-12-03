// admin/js/ui.js
import { state, undo, redo } from './state.js';
import { showComponentSidebar, removeComponentSidebar } from './components.js';
import { showCssSidebar, removeCssSidebar } from './css-editor.js'; 

let activeMenuHandler = null;

// --- UIレイヤーとハイライト ---
export function setupUILayer() {
    const old = document.getElementById('editor-ui-layer');
    if (old) old.remove();

    const layer = document.createElement('div');
    layer.id = 'editor-ui-layer';
    layer.style.cssText = `position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483640; pointer-events: none;`;
    document.documentElement.appendChild(layer);

    const highlighter = document.createElement('div');
    highlighter.id = 'editor-highlighter';
    highlighter.style.cssText = `position: fixed; border: 2px solid #2196F3; background: rgba(33, 150, 243, 0.1); display: none; pointer-events: none; z-index: 2147483641; box-sizing: border-box; transition: all 0.05s ease-out;`;
    
    const label = document.createElement('div');
    label.id = 'editor-highlighter-label';
    label.style.cssText = `position: absolute; top: -22px; left: -2px; background: #2196F3; color: white; font-size: 12px; padding: 3px 6px; border-radius: 3px 3px 0 0; white-space: nowrap; font-family: monospace; font-weight: bold; box-shadow: 0 2px 5px rgba(0,0,0,0.2);`;
    highlighter.appendChild(label);
    layer.appendChild(highlighter);
}

export function highlightElement(el) {
    if (!el || el.nodeType !== 1) return;
    state.highlightTarget = el;
    const highlighter = document.getElementById('editor-highlighter');
    const label = document.getElementById('editor-highlighter-label');
    const rect = el.getBoundingClientRect();

    highlighter.style.display = 'block';
    highlighter.style.top = rect.top + 'px';
    highlighter.style.left = rect.left + 'px';
    highlighter.style.width = rect.width + 'px';
    highlighter.style.height = rect.height + 'px';

    let name = el.tagName.toLowerCase();
    if (el.id) name += `#${el.id}`;
    else if (el.classList.length > 0) name += `.${el.classList[0]}`;
    label.innerText = `${name} (${Math.round(rect.width)}x${Math.round(rect.height)})`;
}

export function hideHighlight() {
    const highlighter = document.getElementById('editor-highlighter');
    if (highlighter) highlighter.style.display = 'none';
    state.highlightTarget = null;
}

// --- ツールバー ---
export function setupToolbar(showCssListCallback) { // showCssListCallbackはもう使いませんが引数は残しておきます
    const uiLayer = document.getElementById('editor-ui-layer');
    const toolbar = document.createElement('div');
    toolbar.id = 'editor-toolbar';
    toolbar.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 40px; background: #333; color: white; z-index: 2147483647; display: flex; align-items: center; padding: 0 20px; gap: 15px; box-shadow: 0 2px 5px rgba(0,0,0,0.3); font-family: sans-serif; pointer-events: auto;`;

    toolbar.innerHTML = `<div style="font-weight:bold; margin-right:10px;">🛠️ Editor</div>`;

    const btnStyle = `padding: 5px 15px; background: #555; color: white; border: none; border-radius: 4px; cursor: pointer; font-weight: bold; transition: background 0.2s;`;

    // 1. コンポーネント一覧ボタン
    const compBtn = document.createElement('button');
    compBtn.innerText = '📦 コンポーネント一覧';
    compBtn.style.cssText = btnStyle;
    compBtn.onclick = () => {
        removeHtmlSidebar();
        removeCssSidebar(); // ★排他制御
        
        const sidebar = document.getElementById('component-sidebar');
        if (sidebar) removeComponentSidebar();
        else showComponentSidebar();
    };
    toolbar.appendChild(compBtn);

    // 2. CSS一覧ボタン (★修正: 新しいサイドバーを開く)
    const cssBtn = document.createElement('button');
    cssBtn.innerText = '🎨 CSS一覧';
    cssBtn.style.cssText = btnStyle;
    cssBtn.onclick = () => {
        removeHtmlSidebar();
        removeComponentSidebar(); // ★排他制御

        const sidebar = document.getElementById('css-sidebar');
        if (sidebar) removeCssSidebar();
        else showCssSidebar(); // 引数なし＝リスト表示
    };
    toolbar.appendChild(cssBtn);

    // 3. HTMLソースコードボタン
    const htmlBtn = document.createElement('button');
    htmlBtn.innerText = '📝 HTMLソースコード';
    htmlBtn.style.cssText = btnStyle;
    htmlBtn.onclick = () => {
        removeComponentSidebar();
        removeCssSidebar(); // ★排他制御

        const sidebar = document.getElementById('html-sidebar');
        if (sidebar) removeHtmlSidebar();
        else showHtmlSidebar();
    };
    toolbar.appendChild(htmlBtn);

    // 4. 元に戻す・やり直すボタン
    const undoBtn = document.createElement('button');
    undoBtn.id = 'btn-undo';
    undoBtn.innerHTML = '↩️ 元に戻す';
    undoBtn.disabled = true;
    undoBtn.style.cssText = `padding: 5px 10px; background: #444; color: #aaa; border: 1px solid #555; border-radius: 4px; cursor: default; font-size: 12px; margin-left: auto;`;
    undoBtn.onclick = undo;

    const redoBtn = document.createElement('button');
    redoBtn.id = 'btn-redo';
    redoBtn.innerHTML = '↪️ やり直す';
    redoBtn.disabled = true;
    redoBtn.style.cssText = `padding: 5px 10px; background: #444; color: #aaa; border: 1px solid #555; border-radius: 4px; cursor: default; font-size: 12px;`;
    redoBtn.onclick = redo;

    toolbar.appendChild(undoBtn);
    toolbar.appendChild(redoBtn);
    uiLayer.appendChild(toolbar);
    document.body.style.marginTop = '40px';

    // 5. 履歴ボタン更新
    document.addEventListener('historyChanged', () => {
        const activeUndo = state.historyStack.length > 0;
        const activeRedo = state.redoStack.length > 0;
        
        undoBtn.disabled = !activeUndo;
        undoBtn.style.background = activeUndo ? '#2196F3' : '#444';
        undoBtn.style.color = activeUndo ? 'white' : '#aaa';
        undoBtn.style.cursor = activeUndo ? 'pointer' : 'default';
        undoBtn.style.border = activeUndo ? 'none' : '1px solid #555';

        redoBtn.disabled = !activeRedo;
        redoBtn.style.background = activeRedo ? '#2196F3' : '#444';
        redoBtn.style.color = activeRedo ? 'white' : '#aaa';
        redoBtn.style.cursor = activeRedo ? 'pointer' : 'default';
        redoBtn.style.border = activeRedo ? 'none' : '1px solid #555';
    });
}

// --- HTMLソースコードサイドバー ---
function showHtmlSidebar() {

    //  クラス付与
    document.body.classList.add('sidebar-open');

    const uiLayer = document.getElementById('editor-ui-layer');
    const sidebar = document.createElement('div');
    sidebar.id = 'html-sidebar';

    
    sidebar.style.cssText = `position: fixed; top: 0px; right: 0; width: 40%; height: calc(100% - 40px); background: #2d2d2d; border-left: 1px solid #444; box-shadow: -5px 0 15px rgba(0,0,0,0.3); display:flex; flex-direction:column; z-index: 2147483646; pointer-events: auto;`;

    // ヘッダー
    const header = document.createElement('div');
    header.style.cssText = "padding:10px 15px; background:#333; color:#eee; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #444;";
    header.innerHTML = `<span style="font-weight:bold;">📝 HTMLソースコード (全体)</span><button id="close-html-sidebar" style="background:none; border:none; color:#aaa; cursor:pointer; font-size:16px;">×</button>`;
    sidebar.appendChild(header);

    // テキストエリア
    const textarea = document.createElement('textarea');
    // window.saveContent() を使って「きれいな状態（ツールバー除去済）」のHTMLを取得
    textarea.value = typeof window.saveContent === 'function' ? window.saveContent() : document.documentElement.outerHTML;
    textarea.style.cssText = "flex:1; width:100%; background:#1e1e1e; color:#d4d4d4; border:none; padding:15px; font-family:monospace; font-size:12px; line-height:1.5; resize:none; outline:none;";
    sidebar.appendChild(textarea);

    // フッター（保存ボタン）
    const footer = document.createElement('div');
    footer.style.cssText = "padding:15px; background:#333; border-top:1px solid #444;";
    
    const saveBtn = document.createElement('button');
    saveBtn.innerText = "変更を適用してリロード";
    saveBtn.style.cssText = "width:100%; padding:10px; background:#2196F3; color:white; border:none; border-radius:4px; font-weight:bold; cursor:pointer;";
    saveBtn.onclick = async () => {
        // if(!confirm("ソースコードを直接編集して保存します。\n画面がリロードされますがよろしいですか？")) return;
        
        saveBtn.innerText = "保存中...";
        saveBtn.disabled = true;

        // 現在のURLからファイルパスを取得（クエリパラメータ file=... を解析）
        const urlParams = new URLSearchParams(window.location.search);
        const currentFile = urlParams.get('file');

        if (!currentFile) {
            alert("ファイルパスが特定できませんでした。");
            return;
        }

        try {
            // 親ウィンドウ（index.php）と同じAPIエンドポイントを叩く
            const apiUrl = window.location.pathname + '?action=save';

            const res = await fetch(apiUrl, { // ← '?action=save' から apiUrl に変更
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file: currentFile,
                    html: textarea.value
                })
            });

            if (!res.ok) throw new Error("保存に失敗しました");

            // キャッシュ回避してリロード
            const currentUrl = new URL(window.location.href);
            currentUrl.searchParams.set('t', Date.now() + '_' + Math.random()); 
            
            window.location.href = currentUrl.toString();
            
        } catch (e) {
            alert("エラー: " + e.message);
            saveBtn.innerText = "変更を適用してリロード";
            saveBtn.disabled = false;
        }
    };
    
    footer.appendChild(saveBtn);
    sidebar.appendChild(footer);

    uiLayer.appendChild(sidebar);

    // 閉じるボタンのイベント
    header.querySelector('#close-html-sidebar').onclick = removeHtmlSidebar;
}

function removeHtmlSidebar() {
    document.body.classList.remove('sidebar-open');
    
    const sidebar = document.getElementById('html-sidebar');
    if (sidebar) sidebar.remove();
}

// --- 6.コンテキストメニュー ---
export function showContextMenu(x, y, actions, targetElement) {
    // 既に開いているメニューがあれば閉じる（この時、古い監視も消える）
    closeContextMenu();

    const uiLayer = document.getElementById('editor-ui-layer');
    const menu = document.createElement('div');
    menu.className = 'editor-context-menu';
    menu.style.cssText = `position: fixed; top: ${y}px; left: ${x}px; background: white; border: 1px solid #ccc; border-radius: 5px; box-shadow: 0 4px 15px rgba(0,0,0,0.3); z-index: 2147483647; min-width: 260px; font-family: sans-serif; overflow: hidden; animation: fadeIn 0.1s ease-out; pointer-events: auto;`;

    const header = document.createElement('div');
    header.style.cssText = "background:#f5f5f5; padding:8px 12px; font-size:11px; color:#666; border-bottom:1px solid #eee;";
    let tagName = targetElement.tagName.toLowerCase();
    if(targetElement.id) tagName += `#${targetElement.id}`;
    header.innerText = `対象: <${tagName}>`;
    menu.appendChild(header);

    actions.forEach(action => {
        const btn = document.createElement('div');
        btn.innerText = action.label;
        btn.style.cssText = `padding: 10px 15px; cursor: pointer; font-size: 13px; color: #333; border-bottom: 1px solid #f9f9f9; transition: background 0.1s;`;
        btn.onmouseenter = () => btn.style.background = "#eef7ff";
        btn.onmouseleave = () => btn.style.background = "white";
        btn.onclick = () => { closeContextMenu(); action.handler(); };
        menu.appendChild(btn);
    });

    const cancelBtn = document.createElement('div');
    cancelBtn.innerText = "キャンセル";
    cancelBtn.style.cssText = "padding:8px 15px; cursor:pointer; font-size:11px; color:#999; text-align:center; background:#fafafa;";
    cancelBtn.onclick = closeContextMenu;
    menu.appendChild(cancelBtn);

    uiLayer.appendChild(menu);

    const rect = menu.getBoundingClientRect();
    if (rect.bottom > window.innerHeight) menu.style.top = (window.innerHeight - rect.height - 20) + 'px';
    if (rect.right > window.innerWidth) menu.style.left = (window.innerWidth - rect.width - 20) + 'px';

    // 監視イベントを変数 activeMenuHandler に保存する
    setTimeout(() => {
        const closeOnClickOutside = function(e) {
            if (!menu.contains(e.target)) {
                closeContextMenu();
            }
        };
        activeMenuHandler = closeOnClickOutside;
        document.addEventListener('click', closeOnClickOutside);
    }, 0);
}

export function closeContextMenu() {
    document.querySelectorAll('.editor-context-menu').forEach(el => el.remove());

    if (activeMenuHandler) {
        document.removeEventListener('click', activeMenuHandler);
        activeMenuHandler = null;
    }
}

export function setupHelpButton() {
    const uiLayer = document.getElementById('editor-ui-layer');
    const btn = document.createElement('button');
    btn.id = 'editor-help-btn';
    btn.innerText = "?";
    btn.style.cssText = "position:fixed; bottom:20px; right:20px; width:50px; height:50px; border-radius:50%; background:#333; color:white; font-size:24px; font-weight:bold; border:2px solid #fff; cursor:pointer; pointer-events:auto; box-shadow:0 4px 10px rgba(0,0,0,0.5);";
    btn.onclick = (e) => { 
        e.stopPropagation(); 
        alert("【操作方法】\n・クリック: 編集\n・Ctrl+クリック: HTML編集"); 
    };
    uiLayer.appendChild(btn);
}