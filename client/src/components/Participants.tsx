import { Participant } from "../types";

interface Props {
  participants: Participant[];
}

export default function Participants({ participants }: Props) {
  if (participants.length === 0) return null;

  return (
    <div className="participants" title="Сейчас в документе">
      {participants.map((p) => (
        <span
          key={p.userId}
          className="avatar"
          style={{ backgroundColor: p.color }}
          title={p.isMe ? `${p.name} (вы)` : p.name}
        >
          {p.name.trim().charAt(0).toUpperCase()}
        </span>
      ))}
    </div>
  );
}
