// admin/js/dashboard.js

// --- DOMContentLoadedで全てを実行 ---
document.addEventListener('DOMContentLoaded', () => {

    // PHPから渡された変数を取得（安全な取得）
    const currentFile = window.appConfig ? window.appConfig.currentFile : '';
    const iframe = document.getElementById('editor-frame');
    const contextMenu = document.getElementById('context-menu');

    let menuTargetFile = "";
    let menuTargetName = "";
    
    // ==========================================================
    // ★ここから関数定義
    // ==========================================================

    // 1. 表示モード切り替え
    function changeViewMode(mode) {
        if (mode === 'full') {
            document.getElementById('view-mode-select').value = '';
        }
        if (iframe && iframe.contentWindow && iframe.contentWindow.editorAPI) {
            iframe.contentWindow.editorAPI.setViewMode(mode);
        }
    }

    // 2. 内部機能呼び出し
    function callEditorFunc(funcName) {
        if (iframe && iframe.contentWindow && iframe.contentWindow.editorAPI) {
            if (typeof iframe.contentWindow.editorAPI[funcName] === 'function') {
                iframe.contentWindow.editorAPI[funcName]();
            }
        } else {
            alert("エディタの読み込み中です。少々お待ちください。");
        }
    }

    function toggleFolder(element) {
        element.classList.toggle("caret-down");
        const nested = element.nextElementSibling;
        if (nested) nested.classList.toggle("active");
    }

    // チェックボックスの状態に応じてサイドバーの幅も切り替える
    function toggleFileView(checkbox) {
        const treeRoot = document.getElementById('file-tree-root');
        const sidebar = document.getElementById('sidebar');

        if (checkbox.checked) {
            treeRoot.classList.add('show-all');
            if(sidebar) sidebar.classList.add('wide');
        } else {
            treeRoot.classList.remove('show-all');
            if(sidebar) sidebar.classList.remove('wide');
        }
    }

    function showFileMenu(e, filePath, fileName) {
        e.preventDefault();
        menuTargetFile = filePath;
        menuTargetName = fileName;
        contextMenu.style.top = e.clientY + 'px';
        contextMenu.style.left = e.clientX + 'px';
        contextMenu.style.display = 'block';
    }

    document.addEventListener('click', function(e) {
        if (!contextMenu.contains(e.target)) {
            contextMenu.style.display = 'none';
        }
    });

    async function menuDuplicate() {
        if (!confirm(`${menuTargetName} を複製しますか？`)) return;
        try {
            const res = await fetch(`?action=duplicate&file=${encodeURIComponent(menuTargetFile)}`, {
                method: 'POST'
            });
            const data = await res.json();
            alert(data.msg);
            reloadTree();
        } catch (e) {
            alert('エラーが発生しました');
        }
    }

    async function menuRename() {
        const newName = prompt("新しいファイル名を入力してください:", menuTargetName);
        if (!newName || newName === menuTargetName) return;
        try {
            const res = await fetch(`?action=rename`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    file: menuTargetFile,
                    newName: newName
                })
            });
            const data = await res.json();
            alert(data.msg);
            if (data.msg.includes('変更しました')) reloadTree();
        } catch (e) {
            alert('エラーが発生しました');
        }
    }

    async function menuDelete() {
        if (!confirm(`本当に ${menuTargetName} を削除しますか？\nこの操作は元に戻せません。`)) return;
        try {
            const res = await fetch(`?action=delete&file=${encodeURIComponent(menuTargetFile)}`, {
                method: 'POST'
            });
            const data = await res.json();
            alert(data.msg);
            if (menuTargetFile === currentFile) location.href = "?";
            else reloadTree();
        } catch (e) {
            alert('エラーが発生しました');
        }
    }

    function openPreview() {
        const url = '../' + currentFile;
        window.open(url, '_blank');
    }

    function downloadZip() {
        if (!confirm("現在編集中のサイトフォルダを丸ごとZIPでダウンロードしますか？")) return;
        window.location.href = '?action=download_zip&file=' + encodeURIComponent(currentFile);
    }

    async function saveChanges() {
        if (!iframe) return;
        let htmlContent;
        try {
            if (typeof iframe.contentWindow.saveContent === 'function') {
                htmlContent = iframe.contentWindow.saveContent();
            } else {
                htmlContent = iframe.contentDocument.documentElement.outerHTML;
            }
        } catch (e) {
            return;
        }

        const btn = document.querySelector('.btn-save');
        btn.innerText = "保存中...";
        btn.disabled = true;

        try {
            const res = await fetch('?action=save', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    file: currentFile,
                    html: htmlContent
                })
            });
            if (!res.ok) throw new Error(res.statusText);
            const data = await res.json();
            alert(data.msg);
            iframe.contentWindow.location.reload();
        } catch (err) {
            alert("保存に失敗しました。");
        } finally {
            btn.innerText = "💾 一時保存";
            btn.disabled = false;
        }
    }

    function showDiff() {
        window.open(`?action=diff&file=${encodeURIComponent(currentFile)}`, '_blank');
    }

    async function doMerge() {
        if (!confirm("本番ファイルに上書きしますか？")) return;
        try {
            const res = await fetch(`?action=merge&file=${encodeURIComponent(currentFile)}`, {
                method: 'POST'
            });
            const data = await res.json();
            alert(data.msg);
            iframe.contentWindow.location.reload();
        } catch (err) {
            alert("処理に失敗しました。");
        }
    }

    async function doRevert() {
        if (!confirm("作業内容を破棄して元に戻しますか？")) return;
        try {
            const res = await fetch(`?action=revert&file=${encodeURIComponent(currentFile)}`, {
                method: 'POST'
            });
            const data = await res.json();
            alert(data.msg);
            iframe.contentWindow.location.reload();
        } catch (err) {
            alert("処理に失敗しました。");
        }
    }

    // --- D&Dアップロード機能 ---
// --- D&Dアップロード機能 (修正版) ---
function handleDragOver(e) {
    // 「すべてのファイルを表示」にチェックがない場合は動作させない
    const chk = document.getElementById('toggle-all-files');
    if (!chk || !chk.checked) return;

    e.preventDefault();
    e.stopPropagation();
    this.classList.add('drag-over');
}

function handleDragLeave(e) {
    const chk = document.getElementById('toggle-all-files');
    if (!chk || !chk.checked) return;

    e.preventDefault();
    e.stopPropagation();
    this.classList.remove('drag-over');
}

async function handleDrop(e) {
    const chk = document.getElementById('toggle-all-files');
    if (!chk || !chk.checked) return;

    e.preventDefault();
    e.stopPropagation();
    this.classList.remove('drag-over');

    const files = e.dataTransfer.files;
    if (files.length === 0) return;

    // ▼ 今回の追加ロジック: ZIPが含まれているか判定
    let hasZip = false;
    let zipName = "";
    for (let i = 0; i < files.length; i++) {
        if (files[i].name.toLowerCase().endsWith('.zip')) {
            hasZip = true;
            zipName = files[i].name;
            break;
        }
    }

    // ドロップされた場所のパスを取得
    let folderPath = this.getAttribute('data-path');
    let confirmMsg = "";

    // ▼ ZIPなら強制的にルート(.)にする分岐
    if (hasZip) {
        folderPath = '.'; // adminの親(ルート)を指す
        confirmMsg = `ZIPファイル (${zipName}) を検知しました。\n\nフォルダ指定を無視して、\n「サイトのルート階層」に解凍・配置しますか？`;
    } else {
        confirmMsg = `"${folderPath}" フォルダに ${files.length} 個のファイルをアップロードしますか？`;
    }

    if (!confirm(confirmMsg)) return;

    const formData = new FormData();
    formData.append('dir', folderPath);
    for (let i = 0; i < files.length; i++) {
        formData.append('files[]', files[i]);
    }

    try {
        this.style.opacity = "0.5"; // 処理中表示

        const res = await fetch('?action=upload_file', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();

        this.style.opacity = "1";

        if (res.ok) {
            // 成功したらツリーを再読み込みして反映
            alert(data.msg);
            await reloadTree();
        } else {
            alert("エラー: " + data.msg);
        }
    } catch (err) {
        alert("アップロードエラーが発生しました");
        console.error(err);
        location.reload();
    }
}

    // ツリー再読み込み
    async function reloadTree() {
        try {
            const res = await fetch('?action=reload_tree&file=' + encodeURIComponent(currentFile) + '&t=' + Date.now());
            const html = await res.text();
            document.getElementById('file-tree-root').innerHTML = html;
            rebindEvents();
            const chk = document.getElementById('toggle-all-files');
            if (chk) toggleFileView(chk);
        } catch (e) { console.error("Tree reload failed", e); }
    }

    // イベントリスナー再設定
    function rebindEvents() {
        document.querySelectorAll('.droppable-folder').forEach(el => {
            el.removeEventListener('dragover', handleDragOver);
            el.removeEventListener('dragleave', handleDragLeave);
            el.removeEventListener('drop', handleDrop);
            el.addEventListener('dragover', handleDragOver);
            el.addEventListener('dragleave', handleDragLeave);
            el.addEventListener('drop', handleDrop);
        });
    }

    // ==========================================================
    // ★重要: インラインHTMLから呼び出せるように関数をグローバルに公開
    // ==========================================================
    window.changeViewMode = changeViewMode;
    window.callEditorFunc = callEditorFunc;
    window.toggleFileView = toggleFileView;
    window.showFileMenu = showFileMenu;
    window.toggleFolder = toggleFolder;
    
    window.menuDuplicate = menuDuplicate;
    window.menuRename = menuRename;
    window.menuDelete = menuDelete;
    window.openPreview = openPreview;
    window.downloadZip = downloadZip;
    window.saveChanges = saveChanges;
    window.showDiff = showDiff;
    window.doMerge = doMerge;
    window.doRevert = doRevert;

    // 初回実行
    rebindEvents();
});