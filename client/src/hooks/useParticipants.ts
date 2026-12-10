import { useEffect, useState } from "react";
import { Awareness } from "y-protocols/awareness";
import { Participant } from "../types";

export function useParticipants(awareness: Awareness, currentUserId: number) {
  const [participants, setParticipants] = useState<Participant[]>([]);

  useEffect(() => {
    const update = () => {
      const map = new Map<number, Participant>();
      awareness.getStates().forEach((state, clientId) => {
        const user = state.user as { name?: string; color?: string } | undefined;
        if (!user || !user.name) return;
        const userId = typeof state.userId === "number" ? (state.userId as number) : -clientId;
        if (map.has(userId)) return;
        map.set(userId, {
          userId,
          name: user.name,
          color: user.color ?? "#7a8294",
          isMe: userId === currentUserId
        });
      });
      const list = Array.from(map.values()).sort((a, b) => Number(b.isMe) - Number(a.isMe));
      setParticipants(list);
    };

    update();
    awareness.on("change", update);
    return () => {
      awareness.off("change", update);
    };
  }, [awareness, currentUserId]);

  return participants;
}
