import { DocumentEditor } from '../../../components/editor/document-editor';

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  return <DocumentEditor id={(await params).id} />;
}
