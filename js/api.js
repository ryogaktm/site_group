// admin/js/api.js

export async function getComponents() {
    const apiUrl = window.location.pathname + '?action=load_components';
    try {
        const res = await fetch(apiUrl);
        if (!res.ok) throw new Error();
        return await res.json();
    } catch (e) { return []; }
}

export async function saveComponents(list) {
    const apiUrl = window.location.pathname + '?action=save_components';
    try {
        const res = await fetch(apiUrl, { 
            method: 'POST', 
            headers: {'Content-Type': 'application/json'}, 
            body: JSON.stringify(list) 
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.msg || `サーバーエラー: ${res.status} ${res.statusText}`);
        }
        
        return true;
    } catch (e) { 
        console.error(e);
        alert("保存エラー:\n" + e.message); 
        throw e;
    }
}

export async function loadCssData() {
    const apiUrl = window.location.pathname + '?action=load_css_data';
    try {
        const res = await fetch(apiUrl);
        if (!res.ok) {
            return {};
        }
        const data = await res.json();
    
        if (Array.isArray(data)) {
            return {}; // 配列で来てしまったら、データが壊れているので初期化
        }
        return data || {};
    } catch (e) { 
        console.error("CSS読み込みエラー:", e);
        return {}; 
    }
}

export async function saveCssData(data) {
    const apiUrl = window.location.pathname + '?action=save_css_data';
    try {
        const res = await fetch(apiUrl, { 
            method: 'POST', 
            headers: {'Content-Type': 'application/json'}, 
            body: JSON.stringify(data) 
        });
        
        if (!res.ok) throw new Error(res.statusText);
        // console.log("CSSデータを保存しました");
    } catch (e) { 
        console.error("CSSデータ保存エラー:", e);
    }
}

export async function saveComponentImage(id, base64_data) {
    const apiUrl = window.location.pathname + '?action=save_component_image';
    try {
        const res = await fetch(apiUrl, { 
            method: 'POST', 
            headers: {'Content-Type': 'application/json'}, 
            body: JSON.stringify({ id: id, data: base64_data }) 
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.msg || `サーバーエラー: ${res.status} ${res.statusText}`);
        }
        
        return await res.json(); // {msg: ..., url: ...}
    } catch (e) { 
        console.error("サムネイル保存エラー:", e);
        throw e;
    }
}

// 外部CSSファイル保存
export async function saveExternalCss(cssText) {
    const apiUrl = window.location.pathname + '?action=save_external_css';
    try {
        const res = await fetch(apiUrl, { 
            method: 'POST', 
            headers: {'Content-Type': 'application/json'}, 
            body: JSON.stringify({ css: cssText }) 
        });
        
        if (!res.ok) throw new Error(res.statusText);
        console.log("外部CSSファイルを更新しました");
    } catch (e) { 
        console.error("外部CSS保存エラー:", e);
    }
}

export async function captureElement(element) {
    if (typeof html2canvas === 'undefined') return null;
    try {
        const canvas = await html2canvas(element, { useCORS: true, logging: false, scale: 0.5 });
        return canvas.toDataURL('image/png');
    } catch (e) { return null; }
}