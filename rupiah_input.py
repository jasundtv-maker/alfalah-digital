import streamlit as st


kolom_rupiah = st.components.v2.component(
    "alfalah_rupiah",
    html="""
        <label>Jumlah
            <input type="text" inputmode="numeric" autocomplete="off" placeholder="0">
        </label>
    """,
    css="""
        label { display: grid; gap: .25rem; font-size: .875rem; color: var(--st-text-color); }
        input {
            box-sizing: border-box; width: 100%; min-height: 2.5rem;
            padding: .5rem .75rem; border-radius: .5rem;
            border: 1px solid var(--st-border-color, #527065);
            background: var(--st-secondary-background-color);
            color: var(--st-text-color); font: inherit;
        }
        input:focus { outline: 1px solid var(--st-primary-color); }
        input[aria-invalid="true"] { border-color: #ef8d8d; }
    """,
    js=r"""
        const formatRibuan = digits => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

        export default function ({ parentElement, data, setStateValue }) {
            const label = parentElement.querySelector('label');
            const input = parentElement.querySelector('input');
            label.firstChild.nodeValue = data.label;
            const digitsAwal = data.digits;
            input.value = digitsAwal === null ? '' : formatRibuan(digitsAwal);

            input.oninput = () => {
                const teks = input.value;
                const digits = teks.replace(/\./g, '');
                const valid = /^\d{0,15}$/.test(digits) && (digits !== '' || teks === '');
                input.setAttribute('aria-invalid', String(!valid));
                if (!valid) {
                    setStateValue('digits', null);
                    return;
                }

                const posisi = input.selectionStart ?? teks.length;
                const digitDiKiri = teks.slice(0, posisi).replace(/\./g, '').length;
                const formatted = formatRibuan(digits);
                input.value = formatted;
                let cursor = 0;
                let jumlahDigit = 0;
                while (cursor < formatted.length && jumlahDigit < digitDiKiri) {
                    if (formatted[cursor++] !== '.') jumlahDigit++;
                }
                input.setSelectionRange(cursor, cursor);
                setStateValue('digits', digits);
            };
        }
    """,
)


def input_rupiah(label, *, key):
    state = st.session_state.get(key, {})
    hasil = kolom_rupiah(
        key=key,
        data={"label": label, "digits": state.get("digits", "")},
        default={"digits": ""},
        on_digits_change=lambda: None,
    )
    digits = hasil.digits
    if digits == "":
        return 0
    if not isinstance(digits, str) or not (digits.isascii() and digits.isdecimal() and len(digits) <= 15):
        return None
    return int(digits)
