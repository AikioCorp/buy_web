const BASIC = new Set(Array.from('@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'));
const EXTENDED = new Set(Array.from('^{}\\[~]|€\f'));
export function smsLength(message: string) {
    let units = 0;
    let unicode = false;
    for (const char of message) {
        if (BASIC.has(char)) units++;
        else if (EXTENDED.has(char)) units += 2;
        else { unicode = true; break; }
    }
    if (unicode) units = message.length;
    const single = unicode ? 70 : 160;
    const multipart = unicode ? 67 : 153;
    return { encoding: unicode ? 'Unicode' : 'GSM-7', units, segments: units ? (units <= single ? 1 : Math.ceil(units / multipart)) : 0 };
}
export function normalizeSmsPhone(raw: string): string | null {
    let value = raw.trim().replace(/[\s().-]/g, '');
    if (/^\d{8}$/.test(value)) value = '+223' + value;
    else if (/^00\d+$/.test(value)) value = '+' + value.slice(2);
    else if (/^\d+$/.test(value)) value = '+' + value;
    return /^\+[1-9]\d{7,14}$/.test(value) ? value : null;
}
