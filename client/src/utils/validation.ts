export interface Rule {
  id: string;
  label: string;
  ok: boolean;
}

export function passwordRules(password: string): Rule[] {
  return [
    { id: "length", label: "От 8 до 64 символов", ok: password.length >= 8 && password.length <= 64 },
    { id: "lower", label: "Строчная латинская буква (a-z)", ok: /[a-z]/.test(password) },
    { id: "upper", label: "Заглавная латинская буква (A-Z)", ok: /[A-Z]/.test(password) },
    { id: "digit", label: "Цифра (0-9)", ok: /[0-9]/.test(password) },
    {
      id: "chars",
      label: "Только латиница, цифры и символы, без пробелов",
      ok: password.length > 0 && /^[\x21-\x7E]+$/.test(password)
    }
  ];
}

export function isEmailValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isNameValid(value: string) {
  const length = value.trim().length;
  return length >= 2 && length <= 50;
}
