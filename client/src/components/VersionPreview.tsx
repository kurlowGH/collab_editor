import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";

export default function VersionPreview({ html }: { html: string }) {
  const editor = useEditor(
    {
      extensions: [StarterKit, Image, Table, TableRow, TableHeader, TableCell],
      content: html,
      editable: false
    },
    [html]
  );

  return (
    <div className="version-preview">
      <EditorContent editor={editor} />
    </div>
  );
}
