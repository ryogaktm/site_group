// admin/js/ui.js
import { state, undo, redo } from './state.js';
import { showComponentSidebar, removeComponentSidebar } from './components.js';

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
// ★修正: 引数としてCSS一覧表示用のコールバックを受け取る
export function setupToolbar(showCssListCallback) { 
    const uiLayer = document.getElementById('editor-ui-layer');
    const toolbar = document.createElement('div');
    toolbar.id = 'editor-toolbar';
    toolbar.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 40px; background: #333; color: white; z-index: 2147483647; display: flex; align-items: center; padding: 0 20px; gap: 15px; box-shadow: 0 2px 5px rgba(0,0,0,0.3); font-family: sans-serif; pointer-events: auto;`;

    toolbar.innerHTML = `<div style="font-weight:bold; margin-right:10px;">🛠️ Editor</div>`;

    // コンポーネント一覧ボタン
    const compBtn = document.createElement('button');
    compBtn.innerText = '📦 コンポーネント一覧';
    compBtn.style.cssText = `padding: 5px 15px; background: #555; color: white; border: none; border-radius: 4px; cursor: pointer; font-weight: bold; transition: background 0.2s;`;
    compBtn.onclick = () => {
        const sidebar = document.getElementById('component-sidebar');
        if (sidebar) removeComponentSidebar();
        else showComponentSidebar();
    };
    toolbar.appendChild(compBtn);

    // CSS一覧ボタン
    const cssBtn = document.createElement('button');
    cssBtn.innerText = '🎨 CSS一覧';
    cssBtn.style.cssText = `padding: 5px 15px; background: #555; color: white; border: none; border-radius: 4px; cursor: pointer; font-weight: bold; transition: background 0.2s;`;
    // ★修正: 引数が渡されていない場合のエラーを防ぐ
    cssBtn.onclick = (e) => {
        if (typeof showCssListCallback === 'function') {
            showCssListCallback(e);
        } else {
            alert("CSS一覧機能が正しく読み込まれていません");
        }
    };
    toolbar.appendChild(cssBtn);

    // 元に戻す・やり直すボタン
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

    // 履歴ボタン更新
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

// --- コンテキストメニュー ---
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

    // ★修正: 監視イベントを変数 activeMenuHandler に保存する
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