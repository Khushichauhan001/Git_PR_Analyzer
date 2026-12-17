import { X } from "lucide-react"
import PRAnalyzer from "./PRAnalyzer"
import { useApp } from "../context/AppContext"

// Real analysis in a modal: paste a PR URL, run CodeBERT + Phi-2, save to history.
const AnalyzeModal = ({ open, onClose }) => {
  const { addRun } = useApp()

  if (!open) return null

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center z-[100] p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div className="w-full max-w-2xl relative" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-gray-400 hover:text-white z-10"
          aria-label="Close"
        >
          <X size={20} />
        </button>
        <PRAnalyzer onAnalysisComplete={addRun} />
      </div>
    </div>
  )
}

export default AnalyzeModal
