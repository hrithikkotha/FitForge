/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Absolute API base (e.g. https://host/api). Required for native builds; web uses '/api'. */
    readonly VITE_API_URL?: string;
}

declare module '*.svg?raw' {
    const content: string;
    export default content;
}
