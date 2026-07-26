import { PrototypeEditor } from "@/components/editor/prototype-editor";
import { getCurrentSession } from "@/lib/auth/session";

export default async function EditorPage() {
  const session = await getCurrentSession();

  return (
    <PrototypeEditor
      signedIn={Boolean(session?.user)}
      userId={session?.user?.id ?? null}
    />
  );
}
