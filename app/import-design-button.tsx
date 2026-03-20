"use client"

import { useState, useRef } from "react"
import { Paperclip } from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuPortal,
} from "@/components/ui/dropdown-menu"

export function ImportDesignButton() {
    const [selectedFiles, setSelectedFiles] = useState<File[]>([])
    const fileInputRef = useRef<HTMLInputElement>(null)

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const newFiles = Array.from(e.target.files)
            setSelectedFiles((prev) => [...prev, ...newFiles])
        }
        // reset input so the same files can be selected again if needed
        if (fileInputRef.current) {
            fileInputRef.current.value = ""
        }
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <div className="flex items-center justify-between p-3 bg-purple-600 rounded-lg cursor-pointer hover:bg-purple-500 transition">
                    <div className="flex items-center gap-3">
                        <div className="w-7 h-7 bg-orange-500 rounded-lg flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                            ⟨⟩
                        </div>
                        <span className="font-medium text-sm">Import Design</span>
                    </div>
                </div>
            </DropdownMenuTrigger>

            <DropdownMenuPortal>
                <DropdownMenuContent
                    className="bg-[#2f2f2f] border-[#424242] text-white rounded-xl shadow-lg p-2 min-w-[200px] z-50 ml-4"
                    sideOffset={8}
                    side="right"
                    align="end"
                >
                    <DropdownMenuItem
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer hover:bg-[#424242] focus:bg-[#424242] focus:text-white outline-none transition-colors"
                        onClick={(e) => {
                            e.preventDefault()
                            fileInputRef.current?.click()
                        }}
                    >
                        <Paperclip className="w-4 h-4 text-gray-300" />
                        <span className="text-sm font-medium">Add photos & files</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenuPortal>

            <input
                type="file"
                multiple
                className="hidden"
                ref={fileInputRef}
                onChange={handleFileChange}
            />
        </DropdownMenu>
    )
}
