// admin/js/css-editor.js
import { state } from './state.js';
import { saveCssData } from './api.js';

export function initCustomStyleTag() {
    let style = document.getElementById('editor-custom-css');
    if (!style) {
        style = document.createElement('style');
        style.id = 'editor-custom-css';
        document.head.appendChild(style);
    }
}

// JSONデータから <style> タグを再構築する関数
export function applyCssFromData() {
    const styleTag = document.getElementById('editor-custom-css');
    if (!styleTag) return;

    let cssText = "";
    Object.keys(state.cssData).forEach(clsKey => {
        const item = state.cssData[clsKey];
        if (item && item.css && item.css.trim() !== "") {
            cssText += `.${clsKey} { ${item.css} }\n`;
        }
    });
    styleTag.textContent = cssText;
}

export function renderCssEditor(container) {
    const header = document.createElement('div');
    header.style.cssText = "padding:15px; background:#fff; border-bottom:1px solid #ddd;";
    header.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h3 style="margin:0; font-size:16px;">🎨 CSS簡単編集</h3>
            <button id="close-css-btn" style="padding:4px 10px; cursor:pointer;">閉じる</button>
        </div>
        <div style="font-size:11px; color:#666; background:#eee; padding:5px; border-radius:3px; word-break:break-all;">
            Target: <strong style="color:#2196F3">${state.activeCssSelector}</strong>
        </div>
    `;
    container.appendChild(header);
    header.querySelector('#close-css-btn').onclick = () => document.dispatchEvent(new CustomEvent('closeCssEditor'));

    const tabs = document.createElement('div');
    tabs.style.cssText = "display:flex; border-bottom:1px solid #ddd; background:white;";
    tabs.innerHTML = `
        <button class="css-tab active" data-mode="easy" style="flex:1; padding:10px; border:none; background:#eef; border-bottom:2px solid #2196F3; font-weight:bold; cursor:pointer;">簡単編集</button>
        <button class="css-tab" data-mode="code" style="flex:1; padding:10px; border:none; background:#fff; border-bottom:2px solid transparent; cursor:pointer;">ソースコード</button>
    `;
    container.appendChild(tabs);

    const content = document.createElement('div');
    content.style.cssText = "flex:1; overflow-y:auto; padding:15px; padding-bottom:50px;";
    container.appendChild(content);

    // --- CSS操作ロジック ---
    
    // キー名取得 (例: .cls_abc -> cls_abc)
    const targetKey = state.activeCssSelector.startsWith('.') ? state.activeCssSelector.substring(1) : state.activeCssSelector;
    
    // JSONデータの初期化
    if (!state.cssData[targetKey]) {
        state.cssData[targetKey] = { label: "新規スタイル", css: "" };
    }

    // ダミー要素でスタイル解析
    const dummyEl = document.createElement('div');
    dummyEl.style.cssText = state.cssData[targetKey].css || "";

    const getVal = (prop) => dummyEl.style.getPropertyValue(prop).trim();

    const updateCss = (prop, val) => {
        if (val === null || val === '') {
            dummyEl.style.removeProperty(prop);
        } else {
            dummyEl.style.setProperty(prop, val);
        }
        
        // JSON更新
        state.cssData[targetKey].css = dummyEl.style.cssText;
        
        // 画面反映
        applyCssFromData();
        
        // サーバー保存
        saveCssData(state.cssData);
    };

    const parseValue = (str) => {
        if(!str) return { num: '', unit: 'px' };
        if(str === 'auto') return { num: '', unit: 'auto' };
        const match = str.match(/^([\d\.\-]+)([a-z%]+)$/);
        if(match) return { num: match[1], unit: match[2] };
        if(!isNaN(parseFloat(str))) return { num: str, unit: 'px' };
        return { num: '', unit: 'px' };
    };

// admin/js/css-editor.js の renderEasyUI 関数を修正

const renderEasyUI = () => {
    content.innerHTML = "";
    const form = document.createElement('div');
    form.style.cssText = "display:flex; flex-direction:column; gap:20px;";

    // ★追加: ラベル編集フィールド (自動生成クラス .cls_xxxx の場合のみ表示)
    if (state.activeCssSelector.startsWith('.cls_')) {
        const clsKey = state.activeCssSelector.substring(1); // ドット除去
        
        const labelBox = document.createElement('div');
        labelBox.style.cssText = "background:#f0f8ff; padding:10px; border-radius:5px; border:1px solid #cceeff;";
        labelBox.innerHTML = `<strong style="display:block; font-size:12px; margin-bottom:5px; color:#006699;">ラベル（説明）</strong>`;
        
        const labelInput = document.createElement('input');
        labelInput.type = "text";
        // 現在のラベルを表示
        labelInput.value = state.cssData[clsKey] ? (state.cssData[clsKey].label || "") : "";
        labelInput.placeholder = "例: 赤いボタン、見出し用など";
        labelInput.style.cssText = "width:100%; padding:5px; border:1px solid #ccc; border-radius:3px; box-sizing:border-box; font-size:13px;";
        
        // 変更時に保存
        labelInput.onchange = (e) => {
            if (!state.cssData[clsKey]) state.cssData[clsKey] = { css: "" };
            state.cssData[clsKey].label = e.target.value;
            saveCssData(state.cssData);
        };
        
        labelBox.appendChild(labelInput);
        form.appendChild(labelBox);
    }

    // --- 以下、既存のコントロール (createBoxControlなどはそのまま) ---
    const createBoxControl = (title, type, bgColor) => {
        // ... (中身は変更なし) ...
        const wrapper = document.createElement('div');
        wrapper.style.cssText = `background:${bgColor}; padding:10px; border-radius:5px; border:1px solid #ddd;`;
        wrapper.innerHTML = `<strong style="display:block; font-size:13px; margin-bottom:10px; color:#333;">${title}</strong>`;
        const grid = document.createElement('div');
        grid.style.cssText = "display:grid; grid-template-columns: 1fr 1fr 1fr; gap:5px;";

        const createSideInput = (label, propName) => {
            const box = document.createElement('div');
            box.style.cssText = "display:flex; flex-direction:column; align-items:center;";
            const { num, unit } = parseValue(getVal(propName));
            
            box.innerHTML = `<span style="font-size:10px;color:#666;margin-bottom:2px;">${label}</span>`;
            const inputGroup = document.createElement('div');
            inputGroup.style.cssText = "display:flex; width:100%; border:1px solid #ccc; border-radius:3px; background:white; overflow:hidden;";
            const numIn = document.createElement('input');
            numIn.type = "number"; numIn.value = num; numIn.style.cssText = "width:100%; border:none; padding:3px; font-size:11px; outline:none;";
            const unitSel = document.createElement('select');
            unitSel.style.cssText = "border:none; border-left:1px solid #eee; font-size:10px; background:#f9f9f9; outline:none; width:45px;";
            ['px', '%', 'em', 'rem', 'vw', 'vh', 'auto', '-'].forEach(u => {
                const opt = document.createElement('option'); opt.value = u === '-' ? '' : u; opt.innerText = u;
                if(u === unit || (u === 'auto' && num === '')) opt.selected = true;
                unitSel.appendChild(opt);
            });
            const apply = () => {
                const n = numIn.value; const u = unitSel.value;
                if (u === 'auto') updateCss(propName, 'auto'); else if (n === '') updateCss(propName, ''); else updateCss(propName, n + u);
            };
            numIn.onchange = apply; unitSel.onchange = apply;
            inputGroup.append(numIn, unitSel); box.appendChild(inputGroup);
            return box;
        };
        const top = createSideInput('上', `${type}-top`); top.style.gridColumn = "2/3"; top.style.gridRow = "1/2";
        const left = createSideInput('左', `${type}-left`); left.style.gridColumn = "1/2"; left.style.gridRow = "2/3";
        const right = createSideInput('右', `${type}-right`); right.style.gridColumn = "3/4"; right.style.gridRow = "2/3";
        const bottom = createSideInput('下', `${type}-bottom`); bottom.style.gridColumn = "2/3"; bottom.style.gridRow = "3/4";
        grid.append(top, left, right, bottom); wrapper.appendChild(grid);
        return wrapper;
    };

    const createColorInput = (label, prop) => {
        const row = document.createElement('div'); row.innerHTML = `<label style="display:block; font-size:12px; color:#666; margin-bottom:3px;">${label}</label>`;
        const wrap = document.createElement('div'); wrap.style.cssText = "display:flex; align-items:center; gap:5px; border:1px solid #ccc; padding:3px; border-radius:3px; background:white;";
        const currentVal = getVal(prop);
        const picker = document.createElement('input'); picker.type = "color"; picker.style.cssText = "width:24px; height:24px; border:none; padding:0; cursor:pointer; background:none;";
        if(currentVal.startsWith('#') && currentVal.length === 7) picker.value = currentVal;
        const text = document.createElement('input'); text.type = "text"; text.value = currentVal; text.placeholder = "#ffffff"; text.style.cssText = "flex:1; border:none; font-size:12px; outline:none;";
        picker.oninput = (e) => { text.value = e.target.value; updateCss(prop, e.target.value); };
        text.onchange = (e) => { updateCss(prop, e.target.value); if(e.target.value.startsWith('#')) picker.value = e.target.value; };
        wrap.append(picker, text); row.appendChild(wrap);
        return row;
    };

    const createValueUnit = (label, prop) => {
        const row = document.createElement('div'); row.innerHTML = `<label style="display:block; font-size:12px; color:#666; margin-bottom:3px;">${label}</label>`;
        const { num, unit } = parseValue(getVal(prop));
        const group = document.createElement('div'); group.style.cssText = "display:flex; border:1px solid #ccc; border-radius:3px; background:white;";
        const numIn = document.createElement('input'); numIn.type = "number"; numIn.value = num; numIn.style.cssText = "flex:1; border:none; padding:5px; font-size:12px; outline:none;";
        const unitSel = document.createElement('select'); unitSel.style.cssText = "border:none; border-left:1px solid #eee; background:#f9f9f9; font-size:11px; outline:none;";
        ['px', 'rem', 'em', '%', 'pt', '-'].forEach(u => {
            const opt = document.createElement('option'); opt.value = u === '-' ? '' : u; opt.innerText = u; if(u === unit) opt.selected = true; unitSel.appendChild(opt);
        });
        const apply = () => { const n = numIn.value; const u = unitSel.value; if (n === '') updateCss(prop, ''); else updateCss(prop, n + u); };
        numIn.onchange = apply; unitSel.onchange = apply;
        group.append(numIn, unitSel); row.appendChild(group);
        return row;
    };

    form.appendChild(createBoxControl("移動 (Margin)", "margin", "#fff8e1"));
    form.appendChild(createBoxControl("余白 (Padding)", "padding", "#e8f5e9"));
    const colorGroup = document.createElement('div'); colorGroup.style.cssText = "display:grid; grid-template-columns:1fr 1fr; gap:10px;";
    colorGroup.appendChild(createColorInput("文字色", "color"));
    colorGroup.appendChild(createColorInput("背景色", "background-color"));
    form.appendChild(colorGroup);
    const fontGroup = document.createElement('div'); fontGroup.style.cssText = "display:grid; grid-template-columns:1fr 1fr; gap:10px;";
    fontGroup.appendChild(createValueUnit("文字サイズ", "font-size"));
    fontGroup.appendChild(createValueUnit("行の高さ", "line-height"));
    form.appendChild(fontGroup);

    const applyBtn = document.createElement('button');
        applyBtn.innerText = "適用";
        applyBtn.style.cssText = "width:100%; padding:10px; background:#2196F3; color:white; border:none; margin-top:20px; cursor:pointer; border-radius:3px; font-weight:bold;";
        
        applyBtn.onclick = async () => {
            // ★修正点1: ボタンを押した瞬間に、現在フォーカスがある入力欄の変更を確定させる
            if (document.activeElement && document.activeElement.tagName === 'INPUT') {
                document.activeElement.blur(); 
            }
    
            // 少し待ってから保存（blurイベントの完了を待つ）
            setTimeout(async () => {
                applyBtn.innerText = "保存中...";
                applyBtn.disabled = true;
                
                await saveCssData(state.cssData);
                
                applyBtn.innerText = "適用して保存";
                applyBtn.disabled = false;
                alert("CSSを保存しました！\n画面右上の「💾 一時保存」も忘れずに行ってください。");
            }, 100);
        };
        form.appendChild(applyBtn);


    content.appendChild(form);
};

    const renderCodeUI = () => {
        content.innerHTML = "";
        const ta = document.createElement('textarea');
        ta.style.cssText = "width:100%; height:300px; font-family:monospace; padding:10px; border:1px solid #ddd; line-height:1.4;";
        
        // JSONのCSSデータを表示 (整形して表示)
        const currentCss = state.cssData[targetKey] ? state.cssData[targetKey].css : "";
        ta.value = `${state.activeCssSelector} {\n  ${currentCss.replace(/; /g, ";\n  ")}\n}`;
        
        const btn = document.createElement('button');
        btn.innerText = "適用";
        btn.style.cssText = "width:100%; padding:10px; background:#2196F3; color:white; border:none; margin-top:10px; cursor:pointer; border-radius:3px;";
        btn.onclick = () => {
            const match = ta.value.match(/\{([\s\S]*)\}/);
            if (match) {
                state.cssData[targetKey].css = match[1].trim();
                applyCssFromData();
                saveCssData(state.cssData);
                //alert("適用しました");
            } else {
                alert("CSS構文エラー: { } で囲んでください");
            }
        };
        content.append(ta, btn);
    };

    renderEasyUI();

    tabs.querySelectorAll('.css-tab').forEach(btn => {
        btn.onclick = () => {
            tabs.querySelectorAll('.css-tab').forEach(b => { b.style.background = "#fff"; b.style.borderBottom = "2px solid transparent"; b.classList.remove('active'); });
            btn.style.background = "#eef"; btn.style.borderBottom = "2px solid #2196F3"; btn.classList.add('active');
            if (btn.dataset.mode === 'easy') renderEasyUI(); else renderCodeUI();
        };
    });
}