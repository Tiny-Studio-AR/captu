import { ChevronUp, Volume2, Wifi } from 'lucide-react'

export const TrayIllustration = ({ label }: { label: string }) => (
  <div className="relative mx-auto w-[340px] select-none" aria-hidden>
    <div className="mb-3 flex justify-end pr-[118px]">
      <div className="flex flex-col items-center gap-1">
        <span className="rounded-[6px] bg-brand px-2 py-0.5 text-[11px] font-medium text-white">
          {label}
        </span>
        <span className="h-4 w-px bg-brand" />
      </div>
    </div>
    <div className="flex h-12 items-center justify-end gap-4 rounded-panel bg-[#202024] px-4 text-[#c9c9d1] [&_svg]:size-4">
      <ChevronUp />
      <span className="size-4 rounded-full bg-[#4a4a50]" />
      <span className="relative flex size-7 items-center justify-center rounded-[7px] ring-2 ring-brand ring-offset-2 ring-offset-[#202024]">
        <img src="/captu-symbol.svg" alt="" className="size-5" draggable={false} />
      </span>
      <span className="size-4 rounded-[4px] bg-[#4a4a50]" />
      <Wifi />
      <Volume2 />
      <span className="font-mono text-[11px] leading-tight text-[#c9c9d1]">
        16:40
        <br />
        30/11
      </span>
    </div>
  </div>
)
