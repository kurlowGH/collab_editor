import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { isEmailValid, isNameValid, passwordRules } from "../utils/validation";

export default function Register() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const rules = passwordRules(password);
  const nameOk = isNameValid(name);
  const emailOk = isEmailValid(email);
  const passwordOk = rules.every((rule) => rule.ok);
  const confirmOk = confirm.length > 0 && confirm === password;
  const canSubmit = nameOk && emailOk && passwordOk && confirmOk && !loading;

  const touch = (field: string) => setTouched((prev) => ({ ...prev, [field]: true }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError("");
    setLoading(true);
    try {
      const data = await authApi.register(email.trim(), name.trim(), password);
      signIn(data);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка регистрации");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Регистрация</h1>
        <p className="subtitle">Создайте аккаунт, чтобы работать с документами</p>

        <label>
          Имя
          <input
            value={name}
            maxLength={50}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => touch("name")}
            autoFocus
          />
          {touched.name && !nameOk && <span className="field-hint">Имя должно содержать от 2 до 50 символов</span>}
        </label>

        <label>
          Почта
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => touch("email")}
          />
          {touched.email && !emailOk && <span className="field-hint">Укажите корректную почту, например name@mail.ru</span>}
        </label>

        <label>
          Пароль
          <div className="password-field">
            <input
              type={show ? "text" : "password"}
              value={password}
              maxLength={64}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => touch("password")}
            />
            <button type="button" className="password-toggle" onClick={() => setShow(!show)}>
              {show ? "Скрыть" : "Показать"}
            </button>
          </div>
        </label>

        <ul className="rules">
          {rules.map((rule) => (
            <li key={rule.id} className={rule.ok ? "ok" : ""}>
              <span>{rule.ok ? "✓" : "○"}</span>
              {rule.label}
            </li>
          ))}
        </ul>

        <label>
          Повторите пароль
          <input
            type={show ? "text" : "password"}
            value={confirm}
            maxLength={64}
            onChange={(e) => setConfirm(e.target.value)}
            onBlur={() => touch("confirm")}
          />
          {touched.confirm && !confirmOk && <span className="field-hint">Пароли не совпадают</span>}
        </label>

        {error && <div className="error">{error}</div>}
        <button type="submit" disabled={!canSubmit}>
          {loading ? "Создание..." : "Создать аккаунт"}
        </button>
        <p>
          Уже есть аккаунт? <Link to="/login">Войти</Link>
        </p>
      </form>
    </div>
  );
}
