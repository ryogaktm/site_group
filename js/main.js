// admin/js/main.js
import { state, pushHistory } from './state.js';

import { setupUILayer, setupToolbar, highlightElement, hideHighlight, showContextMenu, closeContextMenu, setupHelpButton } from './ui.js';

import { initCustomStyleTag, renderCssEditor, applyCssFromData, showCssSidebar } from './css-editor.js'; 
import { showComponentSidebar, removeComponentSidebar, registerComponent, showComponentSelector } from './components.js';
import { loadCssData, saveCssData } from './api.js';
import { VIEW_MODES_CSS, COMMON_CSS } from './styles.js';

// --- ヘルパー関数 ---
function openCSSEditor(selector) {
    state.activeCssSelector = selector;
    
    // ★修正: 閉じる処理を明示的に呼び出す（UI.jsの排他制御と同じ処理）
    removeComponentSidebar();
    removeHtmlSidebar(); // HTMLサイドバーも閉じる
    
    showCssSidebar(selector);
}

function addUniqueClass(el) {
    pushHistory();
    const exist = Array.from(el.classList).find(c => c.startsWith('cls_'));
    if (exist) return exist;

    const cls = 'cls_' + Math.random().toString(36).substr(2, 9);
    el.classList.add(cls);

    if (!state.cssData[cls]) {
        state.cssData[cls] = { label: "名称未設定", css: "" };
        saveCssData(state.cssData);
    }
    return cls;
}


let tempScaleStyle = null;

// 外部から呼び出せるAPIとして定義
window.editorAPI = {
    // 表示モード切り替え
    setViewMode: (mode) => {
        if (!tempScaleStyle) return;
        // 定義ファイルからCSSを取得（なければPCモード）
        const css = VIEW_MODES_CSS[mode] || VIEW_MODES_CSS['pc'];
        // 共通CSSと合わせて適用
        tempScaleStyle.innerHTML = css + COMMON_CSS;
    }
};

// --- DOMContentLoaded ---
document.addEventListener('DOMContentLoaded', async () => {
    console.log("Web Editor Mode Active");

    try {
        const loadedData = await loadCssData();
     
        if (Array.isArray(loadedData) || !loadedData) {
            state.cssData = {};
        } else {
            state.cssData = loadedData;
        }
    } catch (e) {
        state.cssData = {};
    }

    initCustomStyleTag();



    // --- Webサイト部分(body)だけを縮小するCSSを注入 ---
   // --- ★修正: CSS注入処理ブロックを置き換え ---
    const scaleStyle = document.createElement('style');
    scaleStyle.id = 'editor-temp-scale-style';
    document.head.appendChild(scaleStyle);
    tempScaleStyle = scaleStyle; // 参照を保持

    // 初期表示はPCモードにする
    window.editorAPI.setViewMode('pc');
    // ------------------------------------------
    
    // HTML内のCSSを読み取る
    const styleTag = document.getElementById('editor-custom-css');
    if (styleTag && styleTag.sheet) {
        try {
            for (let i = 0; i < styleTag.sheet.cssRules.length; i++) {
                const rule = styleTag.sheet.cssRules[i];
                const match = rule.selectorText.match(/^(\.cls_[a-zA-Z0-9]+)$/);
                if (match) {
                    const clsKey = match[1].substring(1);
                    if (!state.cssData[clsKey]) state.cssData[clsKey] = {};
                    const cssText = rule.cssText.substring(rule.selectorText.length).trim().replace(/^\{|\}$/g, '').trim();
                    state.cssData[clsKey].css = cssText;
                }
            }
        } catch (e) {}
    }
    applyCssFromData();

    setupUILayer();
    setupToolbar(showRegisteredCssList);
    setupHelpButton();
    setupImageDragAndDrop();
    setupHoverEffects();
    highlightBrokenImages();

    // 3. 保存時の処理（修正: CSSをHTMLに埋め込んで保存する）

    window.saveContent = function() {

        // 1. 保存前に一時的なスタイル（body縮小用など）をDOMから除去
        // これを先にやっておかないと、クローン作成時にstyle属性などが残る場合があります
        if (tempScaleStyle) tempScaleStyle.remove();
    
        // 2. bodyやhtmlについた編集用のクラスやスタイルを一時的にクリーンアップ
        document.body.classList.remove('sidebar-open');
        document.documentElement.style.removeProperty('overflow');
        document.documentElement.style.removeProperty('background-color');
        document.body.style.removeProperty('transform');
        document.body.style.removeProperty('transform-origin');
        document.body.style.removeProperty('width');
    
        // --- CSS生成ロジックの修正 ---
        let cssText = "";
        if (state.cssData) {
            Object.keys(state.cssData).forEach(clsKey => {
                const item = state.cssData[clsKey];
                if (item && item.css && item.css.trim() !== "") {
                    let selector = clsKey;
                    
                    // ★修正箇所: cls_ で始まるものは確実にクラスなのでドットをつける
                    if (selector.startsWith('cls_')) {
                        selector = '.' + selector;
                    } 
                    // すでにドットやシャープがある場合はそのまま
                    else if (selector.startsWith('.') || selector.startsWith('#')) {
                        selector = selector;
                    }
                    // 単純な英数字のみ（div, body, h1など）はタグとみなす
                    else if (/^[a-zA-Z0-9]+$/i.test(selector)) {
                        selector = selector;
                    }
                    // それ以外（複合クラスなど）は安全策でドットをつける
                    else {
                        selector = '.' + selector;
                    }
                    
                    cssText += `${selector} { ${item.css} }\n`;
                }
            });
        }
    
        // 3. HTMLをクローン
        const clone = document.documentElement.cloneNode(true);
    
        // クローン側の body/html も念入りに掃除
        const cloneBody = clone.querySelector('body');
        if (cloneBody) {
            cloneBody.classList.remove('sidebar-open');
            // style属性に残った transform などを削除
            cloneBody.style.removeProperty('transform');
            cloneBody.style.removeProperty('transform-origin');
            cloneBody.style.removeProperty('width');
            cloneBody.style.removeProperty('margin-left'); 
            // 編集ハイライトの残骸があれば削除
            cloneBody.style.outline = "";
        }
        
        // クローン内の editor-temp-scale-style をIDで探して確実に削除
        const tempStyleClone = clone.querySelector('#editor-temp-scale-style');
        if (tempStyleClone) tempStyleClone.remove();
    
        // 生成したCSSテキストをクローンのstyleタグに注入
        let editorStyle = clone.querySelector('#editor-custom-css');
        if (!editorStyle && cssText) {
            editorStyle = document.createElement('style');
            editorStyle.id = 'editor-custom-css';
            const head = clone.querySelector('head') || clone.querySelector('body');
            head.appendChild(editorStyle);
        }
        
        if (editorStyle) {
            editorStyle.textContent = cssText;
        }
        
        // エディタ用UIを削除（ただし、CSSデータが入った styleタグ は消さないように除外する）
        const editorElements = clone.querySelectorAll('[id^="editor-"]');
        editorElements.forEach(el => {
            if (el.id !== 'editor-custom-css') {
                el.remove();
            }
        });
    
        const contextMenus = clone.querySelectorAll('.editor-context-menu');
        contextMenus.forEach(el => el.remove());
    
        // 注入されたJSスクリプトの削除
        const scripts = clone.querySelectorAll('script');
        scripts.forEach(s => {
            if (s.src.includes('editor.js') || s.src.includes('html2canvas') || s.src.includes('admin/js/')) {
                s.remove();
            }
        });
    
        // --- 4. 処理が終わったら、編集画面の表示を元に戻す ---
        if (tempScaleStyle && document.head) {
            document.head.appendChild(tempScaleStyle);
            // サイドバーが開いていたならクラスを戻すなどの処理が必要ですが、
            // 画面リロードが入るならそのままでも構いません。
            // 気になる場合は window.editorAPI.setViewMode('pc'); をここで呼ぶと確実です。
        }
    
        return '<!DOCTYPE html>\n' + clone.outerHTML;
    };

    // --- イベントリスナー (モード判定を削除して常時有効化) ---
    document.addEventListener('mousemove', (e) => {
        if (e.target.closest('#editor-ui-layer')) { hideHighlight(); return; }
        
        let target = document.elementFromPoint(e.clientX, e.clientY);
        if (!target) return;

        // Ctrlキーで親要素を選択しやすくする機能は維持
        if (e.ctrlKey || e.metaKey) {
            const block = target.closest('section, article, div, header, footer, main, aside, nav');
            if (block) target = block;
        }

        if (target === document.body || target === document.documentElement) { hideHighlight(); return; }
        highlightElement(target);
    });

    document.addEventListener('mouseout', (e) => {
        if (e.relatedTarget === null) hideHighlight();
    });

    document.addEventListener('click', (e) => handleAction(e));
    
    // 右クリックでも同じメニューを出す
    document.addEventListener('contextmenu', (e) => {
        handleAction(e);
        e.preventDefault(); 
    });

    // --- ダブルクリックイベント ---
    document.addEventListener('dblclick', (e) => {
        if (e.target.closest('#editor-ui-layer') || e.target.closest('.editor-context-menu')) return;

        e.preventDefault();
        e.stopPropagation();

        // ダブルクリック時は、直前のシングルクリックで出たメニューを閉じる
        closeContextMenu();

        const target = e.target;
        const linkNode = target.closest('a');

        // 1. 画像なら差替
        if (target.tagName === 'IMG') {
            openFileSelector(target, 'img');
            return;
        }

        // 2. リンクならURL編集 (画像以外)
        if (linkNode) {
            editLinkUrl(linkNode);
            return;
        }

        // 3. テキストなら編集開始
        const isTextTag = ['P','SPAN','H1','H2','H3','H4','H5','H6','LI','A','BUTTON','LABEL','TD','TH','B','I','STRONG','EM','SMALL','FONT'].includes(target.tagName);
        const hasNoChildren = target.children.length === 0;

        if (target.innerText.trim().length > 0 && (isTextTag || hasNoChildren)) {
            startTextEditing(target);
        }
    });

    document.addEventListener('mouseup', (e) => {
        if ((!e.ctrlKey && !e.metaKey) || e.target.closest('#editor-ui-layer')) return;
        const selection = window.getSelection();
        if (selection.toString().length > 0) {
            e.preventDefault();
            editRangeHTML(selection.getRangeAt(0));
            selection.removeAllRanges();
        }
    });

    document.addEventListener('closeCssEditor', () => {
        state.currentSidebarMode = 'component';
        removeComponentSidebar();
        // サイドバーを閉じるだけで再表示はしない
    });
    showComponentSidebar();
});

// --- アクションハンドラ (統合版) ---
function handleAction(e) {
    if (e.target.closest('.editor-context-menu') || e.target.closest('#editor-toolbar') || e.target.closest('#component-sidebar')) return;
    
    // UIレイヤー上のクリックは無視
    if (e.target.closest('#editor-ui-layer')) return;

    // 編集中（contentEditable）ならメニューを出さずに終了 ---
    if (e.target.isContentEditable) return;

    e.preventDefault();
    e.stopPropagation();

    // ハイライト中の要素 または クリック位置の要素を取得
    let target = state.highlightTarget || document.elementFromPoint(e.clientX, e.clientY);
    
    if (target && target !== document.body && target !== document.documentElement) {
        showIntegratedMenu(target, e.clientX, e.clientY);
    }
}


// 全機能統合メニューを表示する関数
function showIntegratedMenu(target, x, y) {
    // 1. コンテンツ編集系のアクションを取得
    const contentActions = getAvailableActions(target, x, y);
    
    let menuItems = [];

    // --- 分岐処理 ---
    if (contentActions.length > 0) {
        // A. テキスト・画像・リンクなどの「中身」の場合
        // -> 編集アクション + CSS操作 + 削除 を表示
        menuItems = [
            ...contentActions,
            // ★ここに追加しました
            { label: '⬇️ この下に単体の要素を追加', handler: () => showComponentSelector(c => { pushHistory(); target.insertAdjacentHTML('afterend', c.html); }) },
            { label: '📑 この下に複製', handler: () => { pushHistory(); target.insertAdjacentHTML('afterend', target.cloneNode(true).outerHTML); } },
            { label: '📦 単体の要素をコンポーネントとして登録', handler: () => registerComponent(target) },
            { label: '🔄 コンポーネント差替', handler: () => showComponentSelector(c => { pushHistory(); target.outerHTML = c.html; }) },
            
            { 
                label: '■ この部分だけにCSSを追加', 
                handler: () => { const cls = addUniqueClass(target); openCSSEditor('.' + cls); } 
            },
            { 
                label: '■ 登録済みCSSを選択して適用', 
                handler: () => showRegisteredCssSelectorMenu(target, x, y) 
            },
            { 
                label: '■ 既存のCSSセレクタを選択して編集', 
                handler: () => showSelectorSelectMenu(target, x, y) 
            },
            { 
                label: '🗑️ 削除', 
                handler: () => { pushHistory(); target.remove(); hideHighlight(); } 
            }
        ];

    } else {
        // B. 親要素（div, sectionなど）の場合
        // -> コンポーネント操作を含むフルメニューを表示
        menuItems = [
            { label: '⬇️ この下にコンポーネントを追加', handler: () => showComponentSelector(c => { pushHistory(); target.insertAdjacentHTML('afterend', c.html); }) },
            { label: '📑 この下に複製', handler: () => { pushHistory(); target.insertAdjacentHTML('afterend', target.cloneNode(true).outerHTML); } },
            { label: '📦 コンポーネント登録', handler: () => registerComponent(target) },
            { label: '🔄 コンポーネント差替', handler: () => showComponentSelector(c => { pushHistory(); target.outerHTML = c.html; }) },
            
            { 
                label: '■ この部分だけにCSSを追加', 
                handler: () => { const cls = addUniqueClass(target); openCSSEditor('.' + cls); } 
            },
            { 
                label: '■ 登録済みCSSを選択して適用', 
                handler: () => showRegisteredCssSelectorMenu(target, x, y) 
            },
            { 
                label: '■ 既存のCSSセレクタを選択して編集', 
                handler: () => showSelectorSelectMenu(target, x, y) 
            },
            
            { label: '🗑️ 削除', handler: () => { pushHistory(); target.remove(); hideHighlight(); } }
        ];
    }

    showContextMenu(x, y, menuItems, target);
}

// 登録済みCSSメニュー
function showRegisteredCssSelectorMenu(target, x, y) {
    const actions = [];
    const usedClasses = Array.from(target.classList);

    if (!state.cssData) state.cssData = {};

    Object.keys(state.cssData).forEach(cls => {
        if (!cls.startsWith('cls_')) return;
        if (usedClasses.includes(cls)) return;

        const label = state.cssData[cls].label || "名称未設定";
        actions.push({
            label: `➕ ${label} ( .${cls} )`,
            handler: () => {
                pushHistory(); 
                target.classList.add(cls);
                applyCssFromData(); 
            }
        });
    });

    if (actions.length === 0) {
        alert("適用できる登録済みCSSがありません。");
        return;
    }
    showContextMenu(x, y, actions, target);
}

// セレクタ選択メニュー (修正: ラベルがある場合は「ラベル (.クラス名)」の形式で表示)
function showSelectorSelectMenu(target, x, y) {
    const actions = [];
    
    // 1. ID
    if (target.id) {
        actions.push({ label: `ID: #${target.id}`, handler: () => openCSSEditor('#' + target.id) });
    }

    // 2. Class (ここを書き換えました)
   // 2. Class
   if (target.classList.length > 0) {
    target.classList.forEach(cls => {
        let labelText;
        const isCustom = cls.startsWith('cls_'); // ツールで作ったクラスか判定

        // ラベルがある場合: "赤文字 (.cls_xxxx)"
        if (state.cssData[cls] && state.cssData[cls].label) {
            labelText = `${state.cssData[cls].label} ( .${cls} )`;
        } else {
            // ラベルがない場合: "Class: .cls_xxxx"
            labelText = `Class: .${cls}`;
        }
        
        // 編集メニュー
       // 編集メニュー
       actions.push({ 
        label: `✏️ 編集: ${labelText}`, 
        handler: () => {
            // ★修正: 編集画面を開く前に、他のサイドバーを閉じる処理を安全のために追加
            removeComponentSidebar(); 
            showCssSidebar('.' + cls); 
        }
    });

        // ★追加: 削除 (ツールで作ったCSSのみ)
        if (isCustom) {
            actions.push({
                label: `🗑️ 解除: ${labelText}`,
                handler: () => {
                    if(confirm(`この要素から .${cls} を外しますか？\n(設定データ自体は残ります)`)) {
                        pushHistory();
                        target.classList.remove(cls);
                        hideHighlight();
                    }
                }
            });
        }
    });
}
    // 3. Tag
    const tagSel = target.tagName.toLowerCase();
    actions.push({ label: `Tag: ${tagSel} (すべての${tagSel}に適用)`, handler: () => openCSSEditor(tagSel) });

    // 自動生成クラスがあれば、ラベル編集メニューも追加 (ここは変更なし)
    const clsClass = Array.from(target.classList).find(c => c.startsWith('cls_'));
    if (clsClass) {
        // ラベル編集は簡単編集画面で行うため、ここからは削除
    }
    showContextMenu(x, y, actions, target);
}

// コンテンツ編集アクションの取得
function getAvailableActions(target) {
    const actions = [];
    const linkNode = target.closest('a');
    
    // ★重要修正1: 親要素をクリックした時に、内部の画像を勝手に拾わないようにする
    // (target.querySelector('img') を削除し、直接 IMG タグをクリックした時のみ対象にする)
    const imgTarget = (target.tagName === 'IMG') ? target : null; 
    
    if (imgTarget) {
        actions.push({ label: '🖼️ 画像差替', type: 'image', handler: () => openFileSelector(imgTarget, 'img') });
        actions.push({ label: '📝 ALT編集', type: 'alt', handler: () => {
            const val = prompt("ALT属性:", imgTarget.getAttribute('alt')||"");
            if(val!==null) { pushHistory(); imgTarget.setAttribute('alt', val); }
        }});
    }

    // ★重要修正2: 親要素（divなど）が「テキスト編集」扱いにならないよう条件を厳しくする
    // これをしないと、divをクリックした時に「コンポーネント追加」などのメニューが出なくなります
    
    // テキスト編集を許可するタグリスト
    const isTextTag = ['P','SPAN','H1','H2','H3','H4','H5','H6','LI','A','BUTTON','LABEL','TD','TH','B','I','STRONG','EM','SMALL','FONT'].includes(target.tagName);
    // または、子要素を持たない（末端の）要素であること
    const hasNoChildren = target.children.length === 0;

    if (target.tagName !== 'IMG' && target.innerText.trim().length > 0) {
        if (isTextTag || hasNoChildren) {
            actions.push({ label: '✏️ テキスト編集', type: 'text', handler: () => startTextEditing(target) });
        }
    }

    if (linkNode) {
        actions.push({ label: `🔗 リンク変更`, type: 'link', handler: () => editLinkUrl(linkNode) });
    }
    
    const bg = findElementWithBackgroundImage(target);
    if(bg) actions.push({ label: '🎨 背景画像変更', type: 'background', handler: () => openFileSelector(bg, 'background') });
    
    return actions;
}
// --- 編集補助機能 (以下変更なし) ---
function startTextEditing(target) {
    pushHistory();
    target.contentEditable = "true";
    target.focus();
    const style = target.style;
    const org = { out: style.outline, bg: style.backgroundColor, shadow: style.boxShadow };
    style.outline = "2px solid #2196F3"; style.backgroundColor = "rgba(0,0,0,0.05)"; style.boxShadow = "0 0 10px rgba(33,150,243,0.3)";
    target.onblur = () => {
        target.contentEditable = "false";
        style.outline = org.out; style.backgroundColor = org.bg; style.boxShadow = org.shadow;
    };
}

function editLinkUrl(link) {
    const url = prompt("リンク先URL:", link.getAttribute('href'));
    if(url !== null) { pushHistory(); link.setAttribute('href', url); }
}

function editOuterHTML(target) {
    showHtmlEditModal(target.outerHTML, (html) => { pushHistory(); target.outerHTML = html; }, "HTML編集");
}

function editRangeHTML(range) {
    const div = document.createElement('div'); div.appendChild(range.cloneContents());
    showHtmlEditModal(div.innerHTML, (html) => {
        try { pushHistory(); range.deleteContents(); range.insertNode(range.createContextualFragment(html)); }
        catch(e){ alert("HTML適用エラー"); }
    }, "選択範囲HTML編集");
}

function showHtmlEditModal(val, onSave, title) {
    const uiLayer = document.getElementById('editor-ui-layer');
    const over = document.createElement('div');
    over.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:2147483647;display:flex;justify-content:center;align-items:center;pointer-events:auto;";
    const box = document.createElement('div');
    box.style.cssText = "background:white;padding:20px;width:80%;max-width:800px;display:flex;flex-direction:column;border-radius:5px;";
    
    box.innerHTML = `<h3>${title}</h3>`;
    const ta = document.createElement('textarea'); ta.value = val; ta.style.cssText = "width:100%;height:300px;margin-bottom:10px;font-family:monospace;";
    const btn = document.createElement('button'); btn.innerText = "保存"; btn.style.cssText = "padding:10px;background:#4CAF50;color:white;border:none;cursor:pointer;";
    btn.onclick = () => { onSave(ta.value); over.remove(); };
    const cancel = document.createElement('button'); cancel.innerText = "キャンセル"; cancel.style.marginTop="5px"; cancel.onclick = () => over.remove();
    
    box.append(ta, btn, cancel); over.appendChild(box); uiLayer.appendChild(over);
}

function findElementWithBackgroundImage(el) {
    let cur = el;
    while (cur && cur !== document.body) {
        if (window.getComputedStyle(cur).backgroundImage !== 'none') return cur;
        cur = cur.parentElement;
    }
    return null;
}

function openFileSelector(el, mode) {
    const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*';
    input.onchange = e => {
        if(e.target.files[0]) {
            const reader = new FileReader();
            reader.onload = ev => {
                pushHistory();
                const url = ev.target.result;
                if(mode === 'img') {
                    el.setAttribute('src', url);
                    if(el.parentElement.tagName === 'PICTURE') el.parentElement.querySelectorAll('source').forEach(s => s.setAttribute('srcset', url));
                } else el.style.backgroundImage = `url('${url}')`;
            };
            reader.readAsDataURL(e.target.files[0]);
        }
    };
    input.click();
}

function setupImageDragAndDrop() {
    document.addEventListener('dragover', e => { e.preventDefault(); if(e.target.tagName==='IMG') e.target.style.outline="4px solid #2196F3"; });
    document.addEventListener('dragleave', e => { if(e.target.tagName==='IMG') e.target.style.outline=""; });
    document.addEventListener('drop', e => {
        e.preventDefault();
        if(e.target.tagName==='IMG' && e.dataTransfer.files.length>0) {
            e.target.style.outline="";
            const reader=new FileReader();
            reader.onload=ev=>{ pushHistory(); e.target.src=ev.target.result; };
            reader.readAsDataURL(e.dataTransfer.files[0]);
        }
    });
}

function setupHoverEffects() {
    const ui = document.getElementById('editor-ui-layer');
    const label = document.createElement('div');
    label.style.cssText = "position:fixed;background:#333;color:white;padding:2px 6px;font-size:10px;pointer-events:none;display:none;z-index:2147483642;";
    ui.appendChild(label);

    document.addEventListener('mouseover', e => {
        const t = e.target;
        if(t.closest('#editor-ui-layer')) return;
        
        let msg="", col="";
        if(t.tagName==='IMG') { msg="画像"; col="#FF5722"; }
        else if(t.closest('a')) { msg="リンク"; col="#4CAF50"; }
        else if(t.innerText && t.children.length===0) { msg="テキスト"; col="#2196F3"; }
        else {
            // その他の要素も薄くハイライト (レイアウト編集兼用)
            t.style.outline = "1px solid rgba(0,0,255,0.1)";
            return;
        }

        t.style.outline = `1px dashed ${col}`;
        label.innerText = msg; label.style.background = col; label.style.display = 'block';
        const r = t.getBoundingClientRect();
        label.style.top = (r.top-20)+'px'; label.style.left = r.left+'px';
    });
    document.addEventListener('mouseout', e => { 
        e.target.style.outline=""; 
        label.style.display='none'; 
    });
}

function highlightBrokenImages() {
    document.querySelectorAll('img').forEach(img => {
        if ((img.complete && img.naturalWidth === 0) || img.src === "") {
            img.style.border = "5px solid red"; img.style.minWidth = "50px"; img.style.minHeight = "50px"; img.style.backgroundColor = "#ffe6e6";
        }
    });
}

// 登録済みCSS一覧を表示して編集する関数
function showRegisteredCssList() {
    const actions = [];
    
    if (!state.cssData || Object.keys(state.cssData).length === 0) {
        alert("保存されたCSS設定はありません。");
        return;
    }

    Object.keys(state.cssData).forEach(cls => {
        if (!cls.startsWith('cls_')) return;
        const label = state.cssData[cls].label || "名称未設定";
        
        actions.push({
            label: `📝 ${label} ( .${cls} ) を編集`,
            handler: () => openCSSEditor('.' + cls)
        });
    });

    if (actions.length === 0) {
        alert("保存されたCSS設定はありません。");
        return;
    }

    // メニューを表示 (座標はボタンの下あたりに適当に指定)
    showContextMenu(100, 50, actions, document.body);
}