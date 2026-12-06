import { useAuth } from "../context/AuthContext";

export default function Header() {
  const { user, signOut } = useAuth();

  return (
    <header className="topbar">
      <div className="brand">Collab Editor</div>
      <div className="user-box">
        <span>{user?.name}</span>
        <button className="ghost" onClick={signOut}>
          Выйти
        </button>
      </div>
    </header>
  );
}
