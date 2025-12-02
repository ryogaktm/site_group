// admin/js/css-editor.js
import { state } from './state.js';
import { saveCssData } from './api.js';

// RGBをHEXに変換するヘルパー関数
function rgbToHex(rgb) {
    if (!rgb) return '#000000';
    if (rgb.startsWith('#')) return rgb;
    
    const rgbMatch = rgb.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (rgbMatch) {
        const toHex = (n) => parseInt(n).toString(16).padStart(2, '0');
        return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
    }
    return '#000000';
}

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
            // ドット付与のロジックはmain.js側と同様のルールで念のため整形
            let selector = clsKey;
            if (selector.startsWith('cls_')) selector = '.' + selector;
            else if (!selector.startsWith('.') && !selector.startsWith('#') && !/^[a-z0-9]+$/i.test(selector)) selector = '.' + selector;
            
            cssText += `${selector} { ${item.css} }\n`;
        }
    });
    styleTag.textContent = cssText;
}

export function renderCssEditor(container) {
    // コンテナ初期化
    container.innerHTML = '';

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

    // ダミー要素でスタイル解析（既存のCSSをパースするため）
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
    };

    const parseValue = (str) => {
        if(!str) return { num: '', unit: 'px' }; // デフォルトpx
        if(str === 'auto') return { num: '', unit: 'auto' };
        const match = str.match(/^([\d\.\-]+)([a-z%]+)$/);
        if(match) return { num: match[1], unit: match[2] };
        if(!isNaN(parseFloat(str))) return { num: str, unit: 'px' };
        return { num: '', unit: 'px' };
    };

    // -------------------------------------------------------------------------
    // 簡単編集UI (リアルタイム版 + 一括編集 + フォーム値反映修正)
    // -------------------------------------------------------------------------
    const renderEasyUI = () => {
        content.innerHTML = "";
        const form = document.createElement('div');
        form.style.cssText = "display:flex; flex-direction:column; gap:20px;";

        // ▼ 遅延保存（Debounce）
        let saveTimeout = null;
        const debouncedSave = () => {
            if (saveTimeout) clearTimeout(saveTimeout);
            saveTimeout = setTimeout(() => {
                saveCssData(state.cssData);
                console.log("CSS Auto Saved"); 
            }, 1000);
        };

        const updateRealtime = (prop, val) => {
            updateCss(prop, val); 
            debouncedSave();
        };

        // --- ラベル編集 ---
        if (state.activeCssSelector.startsWith('.cls_')) {
            const clsKey = state.activeCssSelector.substring(1);
            const labelBox = document.createElement('div');
            labelBox.style.cssText = "background:#f0f8ff; padding:10px; border-radius:5px; border:1px solid #cceeff;";
            labelBox.innerHTML = `<strong style="display:block; font-size:12px; margin-bottom:5px; color:#006699;">ラベル（説明）</strong>`;
            
            const labelInput = document.createElement('input');
            labelInput.type = "text";
            labelInput.value = state.cssData[clsKey] ? (state.cssData[clsKey].label || "") : "";
            labelInput.placeholder = "例: 赤いボタン、見出し用など";
            labelInput.style.cssText = "width:100%; padding:5px; border:1px solid #ccc; border-radius:3px; box-sizing:border-box; font-size:13px;";
            
            labelInput.onchange = (e) => {
                if (!state.cssData[clsKey]) state.cssData[clsKey] = { css: "" };
                state.cssData[clsKey].label = e.target.value;
                saveCssData(state.cssData);
            };
            labelBox.appendChild(labelInput);
            form.appendChild(labelBox);
        }

        // --- ボックス操作 (Margin/Padding - 一括編集付き) ---
        const createBoxControl = (title, type, bgColor) => {
            const wrapper = document.createElement('div');
            wrapper.style.cssText = `background:${bgColor}; padding:10px; border-radius:5px; border:1px solid #ddd;`;
            wrapper.innerHTML = `<strong style="display:block; font-size:13px; margin-bottom:10px; color:#333;">${title}</strong>`;
            
            // 3x3グリッド (真ん中を入力可能にする)
            const grid = document.createElement('div');
            grid.style.cssText = "display:grid; grid-template-columns: 1fr 1fr 1fr; gap:5px;";

            // 各方向のInput要素への参照を保持するオブジェクト
            const inputs = {}; 

            // 個別入力作成関数
            const createSideInput = (posLabel, propName, key) => {
                const box = document.createElement('div');
                box.style.cssText = "display:flex; flex-direction:column; align-items:center;";
                
                // ★修正: 既存の値を確実に読み込む
                const { num, unit } = parseValue(getVal(propName));
                
                box.innerHTML = `<span style="font-size:10px;color:#666;margin-bottom:2px;">${posLabel}</span>`;
                const inputGroup = document.createElement('div');
                inputGroup.style.cssText = "display:flex; width:100%; border:1px solid #ccc; border-radius:3px; background:white; overflow:hidden;";
                
                const numIn = document.createElement('input');
                numIn.type = "number"; 
                numIn.value = num; 
                numIn.style.cssText = "width:100%; border:none; padding:3px; font-size:11px; outline:none;";
                
                const unitSel = document.createElement('select');
                unitSel.style.cssText = "border:none; border-left:1px solid #eee; font-size:10px; background:#f9f9f9; outline:none; width:45px;";
                // ★修正: pxをデフォルトにする（unitが空ならpxを選択）
                ['px', '%', 'em', 'rem', 'vw', 'vh', 'auto', '-'].forEach(u => {
                    const opt = document.createElement('option'); 
                    opt.value = u === '-' ? '' : u; 
                    opt.innerText = u;
                    if(u === unit || (u === 'px' && num === '' && unit === 'auto')) opt.selected = true;
                    // 明示的に保存されているデータが優先
                    if(u === unit) opt.selected = true;
                    
                    unitSel.appendChild(opt);
                });

                const apply = () => {
                    const n = numIn.value; const u = unitSel.value;
                    let finalVal = '';
                    if (u === 'auto') finalVal = 'auto';
                    else if (n !== '') finalVal = n + u;
                    
                    updateRealtime(propName, finalVal);
                    updateCenterDisplay(); // 入力後に真ん中の表示を更新
                };
                
                numIn.oninput = apply; 
                unitSel.onchange = apply;
                
                inputGroup.append(numIn, unitSel); box.appendChild(inputGroup);
                
                // 参照保存
                inputs[key] = { numIn, unitSel };
                return box;
            };

            // 真ん中（一括入力）作成関数
            const createCenterInput = () => {
                const box = document.createElement('div');
                box.style.cssText = "display:flex; flex-direction:column; align-items:center; justify-content:center;";
                
                box.innerHTML = `<span style="font-size:10px;color:#666;margin-bottom:2px;">ALL</span>`;
                const inputGroup = document.createElement('div');
                inputGroup.style.cssText = "display:flex; width:100%; border:2px solid #2196F3; border-radius:3px; background:white; overflow:hidden;";
                
                const numIn = document.createElement('input');
                numIn.type = "number"; 
                numIn.placeholder = "--";
                numIn.style.cssText = "width:100%; border:none; padding:3px; font-size:11px; outline:none; text-align:center; font-weight:bold;";
                
                const unitSel = document.createElement('select');
                unitSel.style.cssText = "border:none; border-left:1px solid #eee; font-size:10px; background:#f0f8ff; outline:none; width:45px;";
                ['px', '%', 'em', 'rem', 'auto'].forEach(u => {
                    const opt = document.createElement('option'); opt.value = u; opt.innerText = u;
                    unitSel.appendChild(opt);
                });

                // 一括適用の処理
                const applyAll = () => {
                    const n = numIn.value;
                    const u = unitSel.value;
                    if(n === '') return; // 空なら何もしない

                    const val = (u === 'auto') ? 'auto' : n + u;
                    
                    // 上下左右すべてのDOM要素を更新
                    ['top', 'right', 'bottom', 'left'].forEach(k => {
                        inputs[k].numIn.value = n;
                        inputs[k].unitSel.value = u;
                        updateCss(`${type}-${k}`, val);
                    });
                    debouncedSave();
                };

                numIn.oninput = applyAll;
                unitSel.onchange = applyAll;

                inputs['center'] = { numIn, unitSel };
                return box;
            };

            // 配置
            const top = createSideInput('上', `${type}-top`, 'top'); top.style.gridColumn = "2/3"; top.style.gridRow = "1/2";
            const left = createSideInput('左', `${type}-left`, 'left'); left.style.gridColumn = "1/2"; left.style.gridRow = "2/3";
            const right = createSideInput('右', `${type}-right`, 'right'); right.style.gridColumn = "3/4"; right.style.gridRow = "2/3";
            const bottom = createSideInput('下', `${type}-bottom`, 'bottom'); bottom.style.gridColumn = "2/3"; bottom.style.gridRow = "3/4";
            
            const center = createCenterInput(); center.style.gridColumn = "2/3"; center.style.gridRow = "2/3";

            grid.append(top, left, center, right, bottom); 
            wrapper.appendChild(grid);

            // 真ん中の表示を同期する関数
            const updateCenterDisplay = () => {
                const t = { n: inputs.top.numIn.value, u: inputs.top.unitSel.value };
                const r = { n: inputs.right.numIn.value, u: inputs.right.unitSel.value };
                const b = { n: inputs.bottom.numIn.value, u: inputs.bottom.unitSel.value };
                const l = { n: inputs.left.numIn.value, u: inputs.left.unitSel.value };

                // 全て同じ値かどうかチェック
                if (t.n !== '' && t.n === r.n && r.n === b.n && b.n === l.n &&
                    t.u === r.u && r.u === b.u && b.u === l.u) {
                    inputs.center.numIn.value = t.n;
                    inputs.center.unitSel.value = t.u;
                } else {
                    inputs.center.numIn.value = ''; // バラバラなら空（placeholderが表示される）
                }
            };

            // 初回表示更新
            setTimeout(updateCenterDisplay, 0);

            return wrapper;
        };

        // --- カラーピッカー ---
        const createColorInput = (label, prop) => {
            const row = document.createElement('div'); row.innerHTML = `<label style="display:block; font-size:12px; color:#666; margin-bottom:3px;">${label}</label>`;
            const wrap = document.createElement('div'); wrap.style.cssText = "display:flex; align-items:center; gap:5px; border:1px solid #ccc; padding:3px; border-radius:3px; background:white;";
            
            // ★修正: RGBをHexに変換して表示
            let currentVal = getVal(prop);
            const hexVal = rgbToHex(currentVal); 

            const picker = document.createElement('input'); 
            picker.type = "color"; 
            picker.style.cssText = "width:24px; height:24px; border:none; padding:0; cursor:pointer; background:none;";
            picker.value = hexVal;

            const text = document.createElement('input'); 
            text.type = "text"; 
            text.value = currentVal; // テキストボックスには元の値（rgbaなどでも）表示してあげるのが親切かも
            if(currentVal.startsWith('rgb')) text.value = hexVal; // でもHexの方が編集しやすいのでHexにする

            text.placeholder = "#ffffff"; 
            text.style.cssText = "flex:1; border:none; font-size:12px; outline:none;";
            
            picker.oninput = (e) => { 
                text.value = e.target.value; 
                updateRealtime(prop, e.target.value); 
            };
            text.oninput = (e) => { 
                updateRealtime(prop, e.target.value); 
                // 正しいHexが入力されたらピッカーも更新
                if(e.target.value.startsWith('#') && e.target.value.length === 7) picker.value = e.target.value; 
            };
            wrap.append(picker, text); row.appendChild(wrap);
            return row;
        };

        // --- 数値+単位入力 ---
        const createValueUnit = (label, prop) => {
            const row = document.createElement('div'); row.innerHTML = `<label style="display:block; font-size:12px; color:#666; margin-bottom:3px;">${label}</label>`;
            const { num, unit } = parseValue(getVal(prop));
            const group = document.createElement('div'); group.style.cssText = "display:flex; border:1px solid #ccc; border-radius:3px; background:white;";
            
            const numIn = document.createElement('input'); 
            numIn.type = "number"; 
            numIn.value = num; 
            numIn.style.cssText = "flex:1; border:none; padding:5px; font-size:12px; outline:none;";
            
            const unitSel = document.createElement('select'); 
            unitSel.style.cssText = "border:none; border-left:1px solid #eee; background:#f9f9f9; font-size:11px; outline:none;";
            
            // ★修正: pxデフォルト
            ['px', 'rem', 'em', '%', 'pt', '-'].forEach(u => {
                const opt = document.createElement('option'); opt.value = u === '-' ? '' : u; opt.innerText = u; 
                if(u === unit) opt.selected = true; 
                if(u === 'px' && unit === 'auto' && num === '') opt.selected = true; // デフォルト対応
                unitSel.appendChild(opt);
            });
            
            const apply = () => { 
                const n = numIn.value; const u = unitSel.value; 
                if (n === '') updateRealtime(prop, ''); 
                else updateRealtime(prop, n + u); 
            };
            
            numIn.oninput = apply; 
            unitSel.onchange = apply;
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