// "Do it for me" helpers: drive the real UI the way a person would.
//
// React tracks input values internally, so assigning `el.value` is ignored.
// Going through the native prototype setter and dispatching a bubbling
// `input`/`change` event makes React run the component's onChange, for both
// controlled and uncontrolled (defaultValue) inputs.

export const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export const query = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);

/** Resolves once `selector` matches (or null after `timeout` ms). */
export async function waitFor<T extends Element = HTMLElement>(selector: string, timeout = 4000): Promise<T | null> {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        const el = query<T>(selector);
        if (el) return el;
        await sleep(80);
    }
    return null;
}

/** Waits until `predicate()` is true (or `timeout` ms pass). */
export async function waitUntil(predicate: () => boolean, timeout = 4000): Promise<boolean> {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        if (predicate()) return true;
        await sleep(80);
    }
    return false;
}

type ValueElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function setNativeValue(el: ValueElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
}

const resolve = <T extends Element>(target: string | T | null) =>
    (typeof target === 'string' ? query<T>(target) : target);

/** Types `text` into an input/textarea, character by character for text fields. */
export async function typeInto(target: string | HTMLInputElement | HTMLTextAreaElement | null, text: string, perCharMs = 45) {
    const el = resolve(target);
    if (!el) return false;
    el.focus();
    // Number inputs reject partial values like "77." — set those in one go.
    const chunks = el instanceof HTMLInputElement && el.type === 'number' ? [text] : [...text];
    let value = '';
    setNativeValue(el, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    for (const chunk of chunks) {
        value += chunk;
        setNativeValue(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        if (chunks.length > 1) await sleep(perCharMs);
    }
    return true;
}

export function selectValue(target: string | HTMLSelectElement | null, value: string) {
    const el = resolve(target);
    if (!el) return false;
    setNativeValue(el, value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

/** Clicks HTML or SVG elements (SVG elements have no .click()). */
export function clickOn(target: string | Element | null) {
    const el = resolve(target);
    if (!el) return false;
    if (el instanceof HTMLElement) {
        el.click();
    } else {
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    }
    return true;
}
