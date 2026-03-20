export const dynamic = 'force-dynamic';

import { getMessages } from "../actions"
import { buildPreview } from "@/lib/preview-utils"

export default async function PreviewPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  // Handle searchParams robustly for Next.js 14+
  const codeId = typeof searchParams.codeId === 'string' ? searchParams.codeId : undefined;

  if (!codeId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 text-gray-500 font-sans p-4">
        <h1 className="text-xl font-bold mb-2">No Preview ID</h1>
        <p>Please provide a valid codeId in the URL.</p>
      </div>
    )
  }

  try {
    const { messages } = await getMessages(codeId)
    
    if (!messages || messages.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 text-gray-500 font-sans p-4 text-center">
          <h1 className="text-xl font-bold mb-2">Conversation Not Found</h1>
          <p className="text-sm opacity-70 mb-4">ID: {codeId}</p>
          <p>We couldn't find any messages for this conversation.</p>
        </div>
      )
    }

    const lastAssistantMessage = [...messages].reverse().find((m) => m.role === "assistant")

    if (!lastAssistantMessage) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 text-gray-500 font-sans p-4">
          <h1 className="text-xl font-bold mb-2">No AI Response</h1>
          <p>There are no assistant messages to preview in this conversation.</p>
        </div>
      )
    }

    const { preview } = buildPreview(lastAssistantMessage.content)

    return (
      <div className="fixed inset-0 w-screen h-screen bg-white overflow-hidden">
        <iframe
          srcDoc={preview}
          title="Preview"
          className="w-full h-full border-0"
          sandbox="allow-scripts allow-same-origin"
        />
      </div>
    )
  } catch (err) {
    console.error("Preview fetch error:", err);
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 text-red-500 font-sans p-4">
        <h1 className="text-xl font-bold mb-2">Preview Error</h1>
        <p>An error occurred while loading the preview.</p>
      </div>
    )
  }
}
