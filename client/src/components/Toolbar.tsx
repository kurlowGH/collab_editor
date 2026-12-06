import { ChangeEvent, useRef } from "react";
import { Editor } from "@tiptap/react";

interface Props {
  editor: Editor;
  onUploadImage: (file: File) => void;
}

interface BtnProps {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}

function Btn({ label, onClick, active, disabled }: BtnProps) {
  return (
    <button
      type="button"
      className={`tool-btn${active ? " active" : ""}`}
      onClick={onClick}
      disabled={disabled}
    >
      {label}
    </button>
  );
}

export default function Toolbar({ editor, onUploadImage }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const inTable = editor.isActive("table");

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadImage(file);
    e.target.value = "";
  };

  return (
    <div className="editor-toolbar">
      <Btn label="↶" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} />
      <Btn label="↷" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} />
      <span className="tool-sep" />
      <Btn label="Ж" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} />
      <Btn label="К" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} />
      <Btn label="S" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()} />
      <span className="tool-sep" />
      <Btn
        label="H1"
        active={editor.isActive("heading", { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      />
      <Btn
        label="H2"
        active={editor.isActive("heading", { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      />
      <Btn
        label="H3"
        active={editor.isActive("heading", { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      />
      <span className="tool-sep" />
      <Btn
        label="• Список"
        active={editor.isActive("bulletList")}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      />
      <Btn
        label="1. Список"
        active={editor.isActive("orderedList")}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      />
      <Btn
        label="Цитата"
        active={editor.isActive("blockquote")}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      />
      <span className="tool-sep" />
      <Btn
        label="Таблица"
        onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      />
      <Btn label="+ Строка" disabled={!inTable} onClick={() => editor.chain().focus().addRowAfter().run()} />
      <Btn label="+ Столбец" disabled={!inTable} onClick={() => editor.chain().focus().addColumnAfter().run()} />
      <Btn label="Удалить таблицу" disabled={!inTable} onClick={() => editor.chain().focus().deleteTable().run()} />
      <span className="tool-sep" />
      <Btn label="Картинка" onClick={() => fileInput.current?.click()} />
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        onChange={handleFile}
      />
    </div>
  );
}
