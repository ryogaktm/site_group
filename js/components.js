// admin/js/components.js
import { state, pushHistory } from './state.js';
import { getComponents, saveComponents, captureElement, saveComponentImage } from './api.js';
import { renderCssEditor } from './css-editor.js';

export async function showComponentSidebar() {
    const uiLayer = document.getElementById('editor-ui-layer');
    const sidebar = document.createElement('div');
    sidebar.id = 'component-sidebar';
    sidebar.style.cssText = `position: fixed; top: 40px; right: 0; width: 28%; height: calc(100% - 40px); background: #f8f9fa; border-left: 1px solid #ddd; overflow-y: auto; pointer-events: auto; font-family: sans-serif; box-shadow: -5px 0 15px rgba(0,0,0,0.05); display:flex; flex-direction:column;`;

    if (state.currentSidebarMode === 'css') {
        renderCssEditor(sidebar);
    } else {
        await renderComponentList(sidebar);
    }
    uiLayer.appendChild(sidebar);
}

export function removeComponentSidebar() {
    const sidebar = document.getElementById('component-sidebar');
    if (sidebar) sidebar.remove();
}


async function renderComponentList(container) {
    const title = document.createElement('h3');
    title.innerText = "📦 登録コンポーネント";
    title.style.margin = "0 0 15px 0"; title.style.fontSize = "16px"; title.style.padding = "15px"; title.style.borderBottom = "1px solid #ddd";
    container.appendChild(title);

    const list = await getComponents();
    const wrapper = document.createElement('div');
    wrapper.style.padding = "15px";
    
    if (list.length === 0) {
        wrapper.innerHTML += "<p style='color:#666; font-size:13px;'>コンポーネントがありません。<br>画面左のサイトから要素を選んで登録してください。</p>";
    } else {
        const ul = document.createElement('ul');
        ul.style.cssText = "list-style:none; padding:0; margin:0;";

        // ★追加: adminフォルダのルートURLを一度だけ計算
        // 例: /site_group/admin/index.php -> /site_group/admin
        const urlParts = window.location.pathname.split('/');
        urlParts.pop(); 
        const adminRootUrl = urlParts.join('/'); 

        list.forEach(comp => {
            const li = document.createElement('li');
            li.style.cssText = "margin-bottom:15px; background:white; border:1px solid #ddd; border-radius:6px; overflow:hidden; transition: box-shadow 0.2s;";
            li.onmouseenter = () => li.style.boxShadow = "0 3px 10px rgba(0,0,0,0.1)";
            li.onmouseleave = () => li.style.boxShadow = "none";
            li.draggable = true;

            const thumbDiv = document.createElement('div');
            thumbDiv.style.cssText = "height:120px; background:#eee; display:flex; justify-content:center; align-items:center; border-bottom:1px solid #eee; position:relative;";

            // ★修正: JSONの相対パス (comp.thumbnail) を使って正しい絶対URLを構築
            let finalThumbUrl = comp.thumbnail;
            if (finalThumbUrl && !finalThumbUrl.startsWith('data:')) {
                // JSONに保存されたパス (例: comp_thumbs/file.png) を絶対パスに変換
                finalThumbUrl = adminRootUrl + '/' + finalThumbUrl;
            }
            
            // ★修正: 構築した finalThumbUrl をimg srcに使用する
            if (comp.thumbnail) thumbDiv.innerHTML = `<img src="${finalThumbUrl}" style="width:100%; height:100%; object-fit:contain;">`;
            else thumbDiv.innerText = "No Image";
            
            const delBtn = document.createElement('button');
            
            delBtn.innerText = "×";
            delBtn.style.cssText = "position:absolute; top:5px; right:5px; background:rgba(255,255,255,0.8); border:none; border-radius:50%; width:24px; height:24px; cursor:pointer; color:red; font-weight:bold;";
            delBtn.onclick = async (e) => {
                e.stopPropagation();
                const newList = list.filter(c => c.id !== comp.id);
                if(await saveComponents(newList)) {
                    removeComponentSidebar(); showComponentSidebar();
                }
            };
            thumbDiv.appendChild(delBtn);

            const infoDiv = document.createElement('div');
            infoDiv.style.padding = "10px";
            infoDiv.innerHTML = `<strong style="font-size:14px; display:block; margin-bottom:4px;">${comp.name}</strong><span style="font-size:11px; color:#888;">${comp.date.split(' ')[0]}</span>`;

            li.appendChild(thumbDiv); li.appendChild(infoDiv);
            ul.appendChild(li);
        });
        wrapper.appendChild(ul);
    }
    container.appendChild(wrapper);
}

export async function registerComponent(target) {
    const name = prompt("コンポーネントの名前を入力:", target.tagName.toLowerCase());
    if (!name) return;
    
    const uiLayer = document.getElementById('editor-ui-layer');
    const loading = document.createElement('div');
    loading.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);color:white;display:flex;justify-content:center;align-items:center;z-index:999999;pointer-events:auto;";
    loading.innerText = "📸 サムネイル生成中・保存中..."; 
    uiLayer.appendChild(loading);

    try {
        const compId = Date.now().toString(); // IDを先に生成
        const base64_data = await captureElement(target); // Base64データ

        // 1. サムネイルを外部ファイルとしてサーバーに保存
        const saveResult = await saveComponentImage(compId, base64_data); 
        const thumbnailUrl = saveResult.url; 

        // 2. JSONにデータとファイルパスを保存
        const list = await getComponents();
        list.push({ 
            id: compId, 
            name: name, 
            html: target.outerHTML, 
            thumbnail: thumbnailUrl, // ★修正: Base64ではなくURLを保存
            date: new Date().toLocaleString() 
        });
        await saveComponents(list);
        loading.remove();
        alert(`登録完了: ${name}`);
        if (state.currentSidebarMode === 'component') {
            removeComponentSidebar(); showComponentSidebar();
        }
    } catch (e) {
        loading.remove();
        alert("エラーが発生しました: " + e.message);
    }
}

export async function showComponentSelector(onSelect) {
    const list = await getComponents();
    if (list.length === 0) { alert("コンポーネントがありません。"); return; }

    const uiLayer = document.getElementById('editor-ui-layer');
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:2147483646;display:flex;justify-content:center;align-items:center;pointer-events:auto;";
    const content = document.createElement('div');
    content.style.cssText = "background:white;padding:20px;width:80%;max-width:800px;max-height:80%;display:flex;flex-direction:column;border-radius:5px;";
    
    const h3 = document.createElement('h3'); 
    h3.innerText = "挿入するコンポーネントを選択"; 
    h3.style.margin = "0 0 15px 0"; 
    h3.style.fontSize = "18px";
    content.appendChild(h3);
    const ul = document.createElement('ul'); ul.style.cssText = "list-style:none;padding:0;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:15px;margin:0;";

    list.forEach(comp => {
        const li = document.createElement('li');
        li.style.cssText = "border:1px solid #ddd;cursor:pointer;background:white;border-radius:4px;overflow:hidden;transition:transform 0.1s;";
        li.onmouseenter = () => li.style.transform = "scale(1.02)"; li.onmouseleave = () => li.style.transform = "scale(1)";
        li.onclick = () => { onSelect(comp); overlay.remove(); };
        const thumb = document.createElement('div'); thumb.style.cssText = "height:100px;background:#eee;display:flex;justify-content:center;align-items:center;";
        if (comp.thumbnail) thumb.innerHTML = `<img src="../admin/${comp.thumbnail}" style="width:100%;height:100%;object-fit:contain;">`; else thumb.innerText = "No Image";
        const info = document.createElement('div'); info.style.padding = "8px"; info.style.fontSize = "13px"; info.innerHTML = `<strong>${comp.name}</strong>`;
        li.appendChild(thumb); li.appendChild(info); ul.appendChild(li);
    });

    const closeBtn = document.createElement('button'); closeBtn.innerText = "キャンセル"; closeBtn.style.cssText = "margin-top:15px; padding:10px; cursor:pointer;";
    closeBtn.onclick = () => overlay.remove();
    content.appendChild(ul); content.appendChild(closeBtn); overlay.appendChild(content); uiLayer.appendChild(overlay);
}