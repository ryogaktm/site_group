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

// HexをRGBオブジェクトに変換
function hexToRgbObj(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
}

export function initCustomStyleTag() {
    let style = document.getElementById('editor-custom-css');
    if (!style) {
        style = document.createElement('style');
        style.id = 'editor-custom-css';
        document.head.appendChild(style);
    }
}

export function applyCssFromData() {
    const styleTag = document.getElementById('editor-custom-css');
    if (!styleTag) return;

    let cssText = "";
    Object.keys(state.cssData).forEach(clsKey => {
        const item = state.cssData[clsKey];
        if (item && item.css && item.css.trim() !== "") {
            let selector = clsKey;
            if (selector.startsWith('cls_')) selector = '.' + selector;
            else if (!selector.startsWith('.') && !selector.startsWith('#') && !/^[a-z0-9]+$/i.test(selector)) selector = '.' + selector;
            
            cssText += `${selector} { ${item.css} }\n`;
        }
    });
    styleTag.textContent = cssText;
}

export function renderCssEditor(container) {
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

    const targetKey = state.activeCssSelector.startsWith('.') ? state.activeCssSelector.substring(1) : state.activeCssSelector;
    
    if (!state.cssData[targetKey]) {
        state.cssData[targetKey] = { label: "新規スタイル", css: "" };
    }

    const dummyEl = document.createElement('div');
    dummyEl.style.cssText = state.cssData[targetKey].css || "";

    const getVal = (prop) => dummyEl.style.getPropertyValue(prop).trim();

    const updateCss = (prop, val) => {
        if (val === null || val === '') {
            dummyEl.style.removeProperty(prop);
        } else {
            dummyEl.style.setProperty(prop, val);
        }
        state.cssData[targetKey].css = dummyEl.style.cssText;
        applyCssFromData();
    };

    const parseValue = (str) => {
        if(!str) return { num: '', unit: 'px' };
        if(str === 'auto') return { num: '', unit: 'auto' };
        const match = str.match(/^([\d\.\-]+)([a-z%]+)$/);
        if(match) return { num: match[1], unit: match[2] };
        if(!isNaN(parseFloat(str))) return { num: str, unit: 'px' };
        return { num: '', unit: 'px' };
    };

    // -------------------------------------------------------------------------
    // 簡単編集UI
    // -------------------------------------------------------------------------
    const renderEasyUI = () => {
        content.innerHTML = "";
        const form = document.createElement('div');
        form.style.cssText = "display:flex; flex-direction:column; gap:20px;";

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

        // --- ラベル ---
        if (state.activeCssSelector.startsWith('.cls_')) {
            const clsKey = state.activeCssSelector.substring(1);
            const labelBox = document.createElement('div');
            labelBox.style.cssText = "background:#f0f8ff; padding:10px; border-radius:5px; border:1px solid #cceeff;";
            labelBox.innerHTML = `<strong style="display:block; font-size:12px; margin-bottom:5px; color:#006699;">ラベル（説明）</strong>`;
            const labelInput = document.createElement('input');
            labelInput.type = "text";
            labelInput.value = state.cssData[clsKey] ? (state.cssData[clsKey].label || "") : "";
            labelInput.style.cssText = "width:100%; padding:5px; border:1px solid #ccc; border-radius:3px; box-sizing:border-box; font-size:13px;";
            labelInput.onchange = (e) => {
                if (!state.cssData[clsKey]) state.cssData[clsKey] = { css: "" };
                state.cssData[clsKey].label = e.target.value;
                saveCssData(state.cssData);
            };
            labelBox.appendChild(labelInput);
            form.appendChild(labelBox);
        }

        // --- 5方向(上下左右+真ん中)コントロール作成関数 ---
        // propFormatter: プロパティ名を生成する関数 (例: side => `border-${side}-width`)
        const create5WayControl = (title, type, bgColor, propFormatter = null) => {
            const wrapper = document.createElement('div');
            wrapper.style.cssText = `background:${bgColor}; padding:10px; border-radius:5px; border:1px solid #ddd;`;
            wrapper.innerHTML = `<strong style="display:block; font-size:13px; margin-bottom:10px; color:#333;">${title}</strong>`;
            
            const grid = document.createElement('div');
            grid.style.cssText = `
                display: grid; 
                grid-template-columns: 1fr 1fr 1fr; 
                grid-template-rows: auto auto auto; 
                gap: 5px; 
                align-items: end;
            `;

            const inputs = {}; 

            // プロパティ名生成ロジック
            const getPropName = (side) => propFormatter ? propFormatter(side) : `${type}-${side}`;

            const createSideInput = (posLabel, side, key) => {
                const box = document.createElement('div');
                box.style.cssText = "display:flex; flex-direction:column; align-items:center; width:100%;";
                
                const propName = getPropName(side);
                const { num, unit } = parseValue(getVal(propName));
                
                box.innerHTML = `<span style="font-size:10px;color:#666;margin-bottom:2px;">${posLabel}</span>`;
                const inputGroup = document.createElement('div');
                inputGroup.style.cssText = "display:flex; width:100%; border:1px solid #ccc; border-radius:3px; background:white; overflow:hidden;";
                
                const numIn = document.createElement('input');
                numIn.type = "number"; numIn.value = num; 
                numIn.style.cssText = "width:100%; border:none; padding:3px; font-size:11px; outline:none; min-width:0;";
                
                const unitSel = document.createElement('select');
                unitSel.style.cssText = "border:none; border-left:1px solid #eee; font-size:10px; background:#f9f9f9; outline:none; width:40px; flex-shrink:0;";
                ['px', '%', 'em', 'rem', 'vw', 'vh', 'auto', '-'].forEach(u => {
                    const opt = document.createElement('option'); opt.value = u === '-' ? '' : u; opt.innerText = u;
                    if(u === unit || (u === 'px' && num === '' && unit === 'auto')) opt.selected = true;
                    if(u === unit) opt.selected = true;
                    unitSel.appendChild(opt);
                });

                const apply = () => {
                    const n = numIn.value; const u = unitSel.value;
                    let finalVal = '';
                    if (u === 'auto') finalVal = 'auto';
                    else if (n !== '') finalVal = n + u;
                    updateRealtime(propName, finalVal);
                    updateCenterDisplay();
                };
                
                numIn.oninput = apply; unitSel.onchange = apply;
                inputGroup.append(numIn, unitSel); box.appendChild(inputGroup);
                inputs[key] = { numIn, unitSel };
                return box;
            };

            const createCenterInput = () => {
                const box = document.createElement('div');
                box.style.cssText = "display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%;";
                
                box.innerHTML = `<span style="font-size:10px;color:#333;font-weight:bold;margin-bottom:2px;">ALL</span>`;
                const inputGroup = document.createElement('div');
                inputGroup.style.cssText = "display:flex; width:100%; border:2px solid #2196F3; border-radius:3px; background:white; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,0.1);";
                
                const numIn = document.createElement('input');
                numIn.type = "number"; numIn.placeholder = "--";
                numIn.style.cssText = "width:100%; border:none; padding:3px; font-size:11px; outline:none; text-align:center; font-weight:bold; min-width:0;";
                
                const unitSel = document.createElement('select');
                unitSel.style.cssText = "border:none; border-left:1px solid #eee; font-size:10px; background:#f0f8ff; outline:none; width:45px;";
                ['px', '%', 'em', 'rem', 'auto'].forEach(u => {
                    const opt = document.createElement('option'); opt.value = u; opt.innerText = u;
                    unitSel.appendChild(opt);
                });

                const applyAll = () => {
                    const n = numIn.value;
                    const u = unitSel.value;
                    if(n === '') return;

                    const val = (u === 'auto') ? 'auto' : n + u;
                    ['top', 'right', 'bottom', 'left'].forEach(k => {
                        inputs[k].numIn.value = n;
                        inputs[k].unitSel.value = u;
                        updateCss(getPropName(k), val);
                    });
                    
                    // 線(Border)の場合はスタイルがnoneならsolidにする親切設計
                    if (title.includes('線') || title.includes('Border')) {
                        const style = getVal('border-style');
                        if (!style || style === 'none') updateRealtime('border-style', 'solid');
                    }
                    debouncedSave();
                };

                numIn.oninput = applyAll;
                unitSel.onchange = applyAll;
                inputGroup.append(numIn, unitSel); 
                box.appendChild(inputGroup);
                inputs['center'] = { numIn, unitSel };
                return box;
            };

            const top = createSideInput('上', 'top', 'top'); top.style.gridColumn = "2 / 3"; top.style.gridRow = "1 / 2";
            const left = createSideInput('左', 'left', 'left'); left.style.gridColumn = "1 / 2"; left.style.gridRow = "2 / 3";
            const right = createSideInput('右', 'right', 'right'); right.style.gridColumn = "3 / 4"; right.style.gridRow = "2 / 3";
            const bottom = createSideInput('下', 'bottom', 'bottom'); bottom.style.gridColumn = "2 / 3"; bottom.style.gridRow = "3 / 4";
            const center = createCenterInput(); center.style.gridColumn = "2 / 3"; center.style.gridRow = "2 / 3";

            grid.append(top, left, center, right, bottom); 
            wrapper.appendChild(grid);

            const updateCenterDisplay = () => {
                const t = { n: inputs.top.numIn.value, u: inputs.top.unitSel.value };
                const r = { n: inputs.right.numIn.value, u: inputs.right.unitSel.value };
                const b = { n: inputs.bottom.numIn.value, u: inputs.bottom.unitSel.value };
                const l = { n: inputs.left.numIn.value, u: inputs.left.unitSel.value };

                if (t.n !== '' && t.n === r.n && r.n === b.n && b.n === l.n &&
                    t.u === r.u && r.u === b.u && b.u === l.u) {
                    inputs.center.numIn.value = t.n;
                    inputs.center.unitSel.value = t.u;
                } else {
                    inputs.center.numIn.value = ''; 
                }
            };
            setTimeout(updateCenterDisplay, 0);
            return wrapper;
        };


// ---  4隅コントロール (Border Radius用) ---
const createCornerControl = (title, bgColor) => {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = `background:${bgColor}; padding:10px; border-radius:5px; border:1px solid #ddd; margin-top:10px;`;
    wrapper.innerHTML = `<strong style="display:block; font-size:13px; margin-bottom:10px; color:#333;">${title}</strong>`;
    
    const grid = document.createElement('div');
    grid.style.cssText = `
        display: grid; 
        grid-template-columns: 1fr 1fr 1fr; 
        grid-template-rows: auto auto auto; 
        gap: 5px; 
        align-items: end;
    `;

    const inputs = {}; 

    // 個別入力作成
    const createCornerInput = (posLabel, propName, key, col, row) => {
        const box = document.createElement('div');
        box.style.cssText = "display:flex; flex-direction:column; align-items:center; width:100%;";
        
        const { num, unit } = parseValue(getVal(propName));
        
        box.innerHTML = `<span style="font-size:10px;color:#666;margin-bottom:2px;">${posLabel}</span>`;
        const inputGroup = document.createElement('div');
        inputGroup.style.cssText = "display:flex; width:100%; border:1px solid #ccc; border-radius:3px; background:white; overflow:hidden;";
        
        const numIn = document.createElement('input');
        numIn.type = "number"; numIn.value = num; 
        numIn.style.cssText = "width:100%; border:none; padding:3px; font-size:11px; outline:none; min-width:0;";
        
        const unitSel = document.createElement('select');
        unitSel.style.cssText = "border:none; border-left:1px solid #eee; font-size:10px; background:#f9f9f9; outline:none; width:40px; flex-shrink:0;";
        ['px', '%', 'rem', 'em', 'auto', '-'].forEach(u => {
            const opt = document.createElement('option'); opt.value = u === '-' ? '' : u; opt.innerText = u;
            if(u === unit || (u === 'px' && num === '' && unit === 'auto')) opt.selected = true;
            if(u === unit) opt.selected = true;
            unitSel.appendChild(opt);
        });

        const apply = () => {
            const n = numIn.value; const u = unitSel.value;
            let finalVal = '';
            if (u === 'auto') finalVal = 'auto';
            else if (n !== '') finalVal = n + u;
            updateRealtime(propName, finalVal);
            updateCenterDisplay();
        };
        
        numIn.oninput = apply; unitSel.onchange = apply;
        inputGroup.append(numIn, unitSel); box.appendChild(inputGroup);
        
        // グリッド配置
        box.style.gridColumn = col;
        box.style.gridRow = row;

        inputs[key] = { numIn, unitSel };
        return box;
    };

    // 真ん中作成
    const createCenterInput = () => {
        const box = document.createElement('div');
        box.style.cssText = "display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%;";
        box.style.gridColumn = "2 / 3"; 
        box.style.gridRow = "2 / 3";

        box.innerHTML = `<span style="font-size:10px;color:#333;font-weight:bold;margin-bottom:2px;">ALL</span>`;
        const inputGroup = document.createElement('div');
        inputGroup.style.cssText = "display:flex; width:100%; border:2px solid #2196F3; border-radius:3px; background:white; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,0.1);";
        
        const numIn = document.createElement('input');
        numIn.type = "number"; numIn.placeholder = "--";
        numIn.style.cssText = "width:100%; border:none; padding:3px; font-size:11px; outline:none; text-align:center; font-weight:bold; min-width:0;";
        
        const unitSel = document.createElement('select');
        unitSel.style.cssText = "border:none; border-left:1px solid #eee; font-size:10px; background:#f0f8ff; outline:none; width:45px;";
        ['px', '%', 'rem', 'em', 'auto'].forEach(u => {
            const opt = document.createElement('option'); opt.value = u; opt.innerText = u;
            unitSel.appendChild(opt);
        });

        const applyAll = () => {
            const n = numIn.value;
            const u = unitSel.value;
            if(n === '') return;

            const val = (u === 'auto') ? 'auto' : n + u;
            ['tl', 'tr', 'bl', 'br'].forEach(k => {
                inputs[k].numIn.value = n;
                inputs[k].unitSel.value = u;
                const props = {
                    'tl': 'border-top-left-radius',
                    'tr': 'border-top-right-radius',
                    'bl': 'border-bottom-left-radius',
                    'br': 'border-bottom-right-radius'
                };
                updateCss(props[k], val);
            });
            debouncedSave();
        };

        numIn.oninput = applyAll;
        unitSel.onchange = applyAll;
        inputGroup.append(numIn, unitSel); 
        box.appendChild(inputGroup);
        inputs['center'] = { numIn, unitSel };
        return box;
    };

    const tl = createCornerInput('左上', 'border-top-left-radius', 'tl', '1 / 2', '1 / 2');
    const tr = createCornerInput('右上', 'border-top-right-radius', 'tr', '3 / 4', '1 / 2');
    const bl = createCornerInput('左下', 'border-bottom-left-radius', 'bl', '1 / 2', '3 / 4');
    const br = createCornerInput('右下', 'border-bottom-right-radius', 'br', '3 / 4', '3 / 4');
    const center = createCenterInput();

    grid.append(tl, tr, center, bl, br); 
    wrapper.appendChild(grid);

    const updateCenterDisplay = () => {
        const t = { n: inputs.tl.numIn.value, u: inputs.tl.unitSel.value };
        const r = { n: inputs.tr.numIn.value, u: inputs.tr.unitSel.value };
        const b = { n: inputs.bl.numIn.value, u: inputs.bl.unitSel.value };
        const l = { n: inputs.br.numIn.value, u: inputs.br.unitSel.value };

        if (t.n !== '' && t.n === r.n && r.n === b.n && b.n === l.n &&
            t.u === r.u && r.u === b.u && b.u === l.u) {
            inputs.center.numIn.value = t.n;
            inputs.center.unitSel.value = t.u;
        } else {
            inputs.center.numIn.value = ''; 
        }
    };
    setTimeout(updateCenterDisplay, 0);
    return wrapper;
};

     
// --- カラーピッカーに透明度スライダーを追加 ---
const createColorInput = (label, prop) => {
    // 全体を囲む枠
    const container = document.createElement('div');
    container.innerHTML = `<label style="display:block; font-size:12px; color:#666; margin-bottom:3px;">${label}</label>`;

    // --- 1段目: 色選択とテキスト入力 ---
    const colorWrap = document.createElement('div');
    colorWrap.style.cssText = "display:flex; align-items:center; gap:5px; border:1px solid #ccc; padding:3px; border-radius:3px; background:white; margin-bottom:5px;";
    
    let currentVal = getVal(prop);
    
    // 現在の透明度を抽出 (rgbaならその値、それ以外は1)
    let currentOpacity = '1';
    if (currentVal.startsWith('rgba')) {
        const match = currentVal.match(/,\s*([\d\.]+)\s*\)/);
        if (match) currentOpacity = match[1];
    }

    const hexVal = rgbToHex(currentVal); 

    const picker = document.createElement('input'); 
    picker.type = "color"; 
    picker.style.cssText = "width:24px; height:24px; border:none; padding:0; cursor:pointer; background:none;";
    picker.value = hexVal;

    const text = document.createElement('input'); 
    text.type = "text"; 
    text.value = currentVal; // 元の値を表示 (rgbaなど)
    text.style.cssText = "flex:1; border:none; font-size:12px; outline:none;";
    
    colorWrap.append(picker, text);
    container.appendChild(colorWrap);

    // --- 2段目: 透明度スライダー ---
    const opacityWrap = document.createElement('div');
    opacityWrap.style.cssText = "display:flex; align-items:center; gap:8px; padding-left:2px;";
    
    const opLabel = document.createElement('span');
    opLabel.innerText = "透明度:";
    opLabel.style.cssText = "font-size:10px; color:#999;";
    
    const slider = document.createElement('input');
    slider.type = "range";
    slider.min = 0;
    slider.max = 1;
    slider.step = 0.01;
    slider.value = currentOpacity;
    slider.style.cssText = "flex:1; height:4px; cursor:pointer;";

    const opValDisp = document.createElement('span');
    opValDisp.innerText = currentOpacity;
    opValDisp.style.cssText = "font-size:10px; color:#666; width:25px; text-align:right;";

    opacityWrap.append(opLabel, slider, opValDisp);
    container.appendChild(opacityWrap);

    // --- 更新ロジック ---
    const update = () => {
        const hex = picker.value;
        const alpha = slider.value;
        opValDisp.innerText = alpha;

        let finalColor;
        if (alpha == 1) {
            finalColor = hex;
        } else {
            const rgb = hexToRgbObj(hex);
            finalColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
        }

        text.value = finalColor;
        updateRealtime(prop, finalColor);
    };

    picker.oninput = update;
    slider.oninput = update;

    // テキスト直接入力時の同期処理
    text.oninput = (e) => {
        const val = e.target.value;
        updateRealtime(prop, val);

        // もし正しい形式ならピッカーやスライダーも同期させる
        if (val.startsWith('#')) {
            picker.value = val;
            slider.value = 1;
            opValDisp.innerText = '1';
        } else if (val.startsWith('rgba')) {
             const h = rgbToHex(val);
             picker.value = h;
             const match = val.match(/,\s*([\d\.]+)\s*\)/);
             if (match) {
                 slider.value = match[1];
                 opValDisp.innerText = match[1];
             }
        } else if (val.startsWith('rgb')) {
             const h = rgbToHex(val);
             picker.value = h;
             slider.value = 1;
             opValDisp.innerText = '1';
        }
    };

    return container;
};

        // --- Value Unit Input ---
        const createValueUnit = (label, prop) => {
            const row = document.createElement('div'); row.innerHTML = `<label style="display:block; font-size:12px; color:#666; margin-bottom:3px;">${label}</label>`;
            const { num, unit } = parseValue(getVal(prop));
            const group = document.createElement('div'); group.style.cssText = "display:flex; border:1px solid #ccc; border-radius:3px; background:white;";
            
            const numIn = document.createElement('input'); 
            numIn.type = "number"; numIn.value = num; 
            numIn.style.cssText = "flex:1; border:none; padding:5px; font-size:12px; outline:none;";
            
            const unitSel = document.createElement('select'); 
            unitSel.style.cssText = "border:none; border-left:1px solid #eee; background:#f9f9f9; font-size:11px; outline:none;";
            ['px', '%', 'rem', 'em', 'vw', 'vh', 'auto', '-'].forEach(u => {
                const opt = document.createElement('option'); opt.value = u === '-' ? '' : u; opt.innerText = u; 
                if(u === unit) opt.selected = true; 
                if(u === 'px' && unit === 'auto' && num === '') opt.selected = true; 
                unitSel.appendChild(opt);
            });
            
            const apply = () => { 
                const n = numIn.value; const u = unitSel.value; 
                if (n === '') updateRealtime(prop, ''); 
                else updateRealtime(prop, n + u); 
            };
            numIn.oninput = apply; unitSel.onchange = apply;
            group.append(numIn, unitSel); row.appendChild(group);
            return row;
        };

        // --- Select Input ---
        const createSelect = (label, prop, options) => {
            const row = document.createElement('div');
            row.innerHTML = `<label style="display:block; font-size:12px; color:#666; margin-bottom:3px;">${label}</label>`;
            const sel = document.createElement('select');
            sel.style.cssText = "width:100%; padding:5px; border:1px solid #ccc; border-radius:3px; background:white; font-size:12px;";
            const cur = getVal(prop);
            options.forEach(o => {
                const opt = document.createElement('option'); opt.value = o; opt.innerText = o;
                if(cur === o) opt.selected = true;
                sel.appendChild(opt);
            });
            sel.onchange = (e) => updateRealtime(prop, e.target.value);
            row.appendChild(sel);
            return row;
        };

        // --- Checkbox (Bold) ---
        const createCheckbox = (label, prop, checkedVal, uncheckedVal) => {
            const row = document.createElement('div'); 
            row.style.cssText = "display:flex; align-items:center; gap:8px; margin-top:5px;";
            const chk = document.createElement('input'); chk.type = "checkbox";
            const cur = getVal(prop);
            chk.checked = (cur === checkedVal || cur === '700' || cur === 'bold');
            
            chk.onchange = (e) => updateRealtime(prop, e.target.checked ? checkedVal : uncheckedVal);
            
            const txt = document.createElement('label'); txt.innerText = label; txt.style.fontSize="12px";
            row.append(chk, txt);
            return row;
        };

        // --- Slider (Opacity) ---
        const createSlider = (label, prop, min, max, step) => {
            const row = document.createElement('div');
            row.innerHTML = `<label style="display:block; font-size:12px; color:#666; margin-bottom:3px;">${label}</label>`;
            const wrap = document.createElement('div'); wrap.style.cssText = "display:flex; align-items:center; gap:10px;";
            const range = document.createElement('input'); range.type = "range"; range.min=min; range.max=max; range.step=step;
            const cur = getVal(prop);
            range.value = (cur === '') ? 1 : cur;
            range.style.flex = "1";

            const numDisp = document.createElement('span'); numDisp.style.fontSize="12px"; numDisp.style.width="30px";
            numDisp.innerText = range.value;

            range.oninput = (e) => {
                numDisp.innerText = e.target.value;
                updateRealtime(prop, e.target.value);
            };
            wrap.append(range, numDisp); row.appendChild(wrap);
            return row;
        };

        // --- Box Shadow Control (with Transparency) ---
        const createShadowControl = () => {
            const wrapper = document.createElement('div');
            wrapper.style.cssText = "background:#f3e5f5; padding:10px; border-radius:5px; border:1px solid #ddd;";
            wrapper.innerHTML = `<strong style="display:block; font-size:13px; margin-bottom:10px; color:#333;">影 (Box Shadow)</strong>`;

            // 値のパース (簡易版: 10px 10px 5px #000000)
            const current = getVal('box-shadow');
            // 正規表現で X, Y, Blur, Color を抽出（厳密ではないがエディタ生成分には対応）
            let x='0', y='0', blur='0', color='#000000', opacity='1';
            
            if (current && current !== 'none') {
                // rgb(...) などのカラーが先に来る場合や後に来る場合など複雑だが、
                // 基本的に生成ツールは "x y blur color" の順で作ると仮定
                // 色を先に抜く
                let cMatch = current.match(/(#[0-9a-fA-F]{3,8}|rgba?\([\d\s,.]+\))/);
                if (cMatch) {
                    color = cMatch[0];
                    if (color.startsWith('rgba')) {
                        const aMatch = color.match(/,\s*([\d\.]+)\s*\)/);
                        if(aMatch) opacity = aMatch[1];
                        color = rgbToHex(color); // ピッカー用にHex化
                    }
                }
                const nums = current.replace(cMatch ? cMatch[0] : '', '').match(/(-?\d+)/g);
                if (nums) {
                    if(nums[0]) x = nums[0];
                    if(nums[1]) y = nums[1];
                    if(nums[2]) blur = nums[2];
                }
            }

            const grid = document.createElement('div');
            grid.style.cssText = "display:grid; grid-template-columns: 1fr 1fr 1fr; gap:5px; margin-bottom:10px;";
            
            const createNum = (lbl, def) => {
                const dv = document.createElement('div');
                dv.innerHTML = `<span style="font-size:10px;color:#666;">${lbl}</span>`;
                const inp = document.createElement('input'); inp.type="number"; inp.value=def; 
                inp.style.cssText="width:100%; border:1px solid #ccc; padding:3px; border-radius:3px;";
                dv.appendChild(inp);
                return { div: dv, inp: inp };
            };

            const xIn = createNum('横ズレ', x);
            const yIn = createNum('縦ズレ', y);
            const bIn = createNum('広がり', blur);
            
            grid.append(xIn.div, yIn.div, bIn.div);
            wrapper.appendChild(grid);

            // 色と透明度
            const colorRow = document.createElement('div');
            colorRow.innerHTML = `<span style="font-size:10px;color:#666;display:block;margin-bottom:2px;">影の色 & 透明度</span>`;
            const cWrap = document.createElement('div'); cWrap.style.cssText="display:flex; align-items:center; gap:5px;";
            
            const picker = document.createElement('input'); picker.type="color"; picker.value=color;
            picker.style.cssText = "border:none; width:30px; height:30px; cursor:pointer;";
            
            const opRange = document.createElement('input'); opRange.type="range"; opRange.min=0; opRange.max=1; opRange.step=0.01; opRange.value=opacity;
            opRange.style.flex="1";
            
            cWrap.append(picker, opRange);
            colorRow.appendChild(cWrap);
            wrapper.appendChild(colorRow);

            const applyShadow = () => {
                const rgb = hexToRgbObj(picker.value);
                const rgba = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${opRange.value})`;
                // x px y px blur px rgba(...)
                const val = `${xIn.inp.value}px ${yIn.inp.value}px ${bIn.inp.value}px ${rgba}`;
                updateRealtime('box-shadow', val);
            };

            xIn.inp.oninput = applyShadow;
            yIn.inp.oninput = applyShadow;
            bIn.inp.oninput = applyShadow;
            picker.oninput = applyShadow;
            opRange.oninput = applyShadow;

            return wrapper;
        };

        // ========== UIの構築 ==========

        // 1. サイズ
        const sizeGroup = document.createElement('div'); sizeGroup.style.cssText = "display:grid; grid-template-columns:1fr 1fr; gap:10px;";
        sizeGroup.appendChild(createValueUnit("横幅 (Width)", "width"));
        sizeGroup.appendChild(createValueUnit("縦幅 (Height)", "height"));
        form.appendChild(sizeGroup);

        // 2. マージン・パディング
        form.appendChild(create5WayControl("移動 (Margin)", "margin", "#fff8e1"));
        form.appendChild(create5WayControl("余白 (Padding)", "padding", "#e8f5e9"));
        
        // 3. 線 (Border)
        const borderWrap = document.createElement('div'); borderWrap.style.cssText="border:1px solid #ddd; padding:10px; border-radius:5px; background:#fff3e0;";
        borderWrap.innerHTML = `<strong style="display:block; font-size:13px; margin-bottom:10px; color:#333;">線 (Border)</strong>`;
        const bStyleGrid = document.createElement('div'); bStyleGrid.style.cssText="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;";
        bStyleGrid.appendChild(createSelect("種類", "border-style", ['none', 'solid', 'dashed', 'dotted', 'double']));
        bStyleGrid.appendChild(createColorInput("線の色", "border-color"));
        borderWrap.appendChild(bStyleGrid);
        // 5方向の線の太さ (border-{side}-width)
        borderWrap.appendChild(create5WayControl("太さ (Width)", "border", "transparent", (side) => `border-${side}-width`));

      // 丸み (Border Radius) を4隅コントロールに変更
      borderWrap.appendChild(createCornerControl("角の丸み (Border Radius)", "transparent"));

        form.appendChild(borderWrap);

        // 4. フォント・色
        const colorGroup = document.createElement('div'); colorGroup.style.cssText = "display:grid; grid-template-columns:1fr 1fr; gap:10px;";
        colorGroup.appendChild(createColorInput("文字色", "color"));
        colorGroup.appendChild(createColorInput("背景色", "background-color"));
        form.appendChild(colorGroup);

        const fontGroup = document.createElement('div'); fontGroup.style.cssText = "display:grid; grid-template-columns:1fr 1fr; gap:10px;";
        fontGroup.appendChild(createValueUnit("文字サイズ", "font-size"));
        fontGroup.appendChild(createValueUnit("行の高さ", "line-height"));
        form.appendChild(fontGroup);
        form.appendChild(createCheckbox("文字を太くする (Bold)", "font-weight", "bold", "normal"));

        // 5. エフェクト (影・透明度)
        form.appendChild(createShadowControl());
        form.appendChild(createSlider("全体の透明度 (Opacity)", "opacity", 0, 1, 0.1));

        content.appendChild(form);
    };

    const renderCodeUI = () => {
        content.innerHTML = "";
        const ta = document.createElement('textarea');
        ta.style.cssText = "width:100%; height:300px; font-family:monospace; padding:10px; border:1px solid #ddd; line-height:1.4;";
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
                alert("CSS構文エラー");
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