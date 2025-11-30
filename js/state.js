// admin/js/state.js

export const state = {
    isLayoutMode: false,
    highlightTarget: null,
    currentSidebarMode: 'component', // 'component' | 'css'
    activeCssSelector: '',
    historyStack: [],
    redoStack: [],
    cssData: {}
};

const MAX_HISTORY = 10;

export function pushHistory() {
    const currentState = document.body.innerHTML;
    if (state.historyStack.length >= MAX_HISTORY) {
        state.historyStack.shift();
    }
    state.historyStack.push(currentState);
    state.redoStack = [];
    
    // ツールバーの更新イベントを発火
    document.dispatchEvent(new CustomEvent('historyChanged'));
}

export function undo() {
    if (state.historyStack.length === 0) return;
    state.redoStack.push(document.body.innerHTML);
    const prevState = state.historyStack.pop();
    document.body.innerHTML = prevState;
    document.dispatchEvent(new CustomEvent('historyChanged'));
}

export function redo() {
    if (state.redoStack.length === 0) return;
    state.historyStack.push(document.body.innerHTML);
    const nextState = state.redoStack.pop();
    document.body.innerHTML = nextState;
    document.dispatchEvent(new CustomEvent('historyChanged'));
}