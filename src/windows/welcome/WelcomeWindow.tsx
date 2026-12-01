import { useState } from 'react'
import { ArrowRight, Camera } from 'lucide-react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { saveAutostart } from '@/lib/distribution'
import { useT } from '@/lib/i18n'
import { ipc } from '@/lib/ipc'
import type { Language, Settings } from '@/lib/settings'
import { shortcutParts } from '@/lib/shortcut'
import { Button, Kbd, Segmented, Select, Switch } from '@/ui/atoms'
import { ColorChoice, Logo, StepDots } from '@/ui/molecules'
import { PrintScreenCard } from '@/ui/organisms'
import { TrayIllustration } from './TrayIllustration'

type WelcomeWindowProps = {
  settings: Settings
  update: (patch: Partial<Settings>) => Promise<Settings>
}

const Keys = ({ accelerator }: { accelerator: string }) => (
  <span className="inline-flex gap-1 align-middle">
    {shortcutParts(accelerator).map((part) => (
      <Kbd key={part}>{part}</Kbd>
    ))}
  </span>
)

export const WelcomeWindow = ({ settings, update }: WelcomeWindowProps) => {
  const t = useT()
  const [step, setStep] = useState(0)
  const [autostart, setAutostart] = useState(true)

  const finish = async (tryNow: boolean) => {
    if (autostart) await saveAutostart(true).catch(() => undefined)
    await update({ onboarded: true })
    if (!tryNow) return
    await getCurrentWindow().hide()
    window.setTimeout(() => ipc.startCapture('area'), 350)
  }

  const languages: Array<{ value: Language; label: string }> = [
    { value: 'auto', label: t('settings.languageAuto') },
    { value: 'es', label: 'Español' },
    { value: 'en', label: 'English' },
  ]

  return (
    <div className="flex h-full flex-col bg-canvas">
      <header className="flex items-center justify-between px-8 pt-6">
        <Logo height={28} />
        <StepDots count={4} current={step} />
      </header>

      <main className="flex flex-1 flex-col justify-center px-14">
        {step === 0 && (
          <div className="max-w-[460px]">
            <h1 className="font-display text-[28px] leading-tight font-semibold tracking-[-0.02em] text-text">
              {t('welcome.title')}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-text-soft">{t('welcome.body')}</p>
            <div className="mt-8 grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-4">
              <span className="text-[13px] text-text-muted">{t('settings.language')}</span>
              <div>
                <Select
                  label={t('settings.language')}
                  value={settings.language}
                  options={languages}
                  onValueChange={async (language) => {
                    await update({ language })
                    await ipc.applySettings()
                  }}
                />
              </div>
              <span className="text-[13px] text-text-muted">{t('settings.theme')}</span>
              <div>
                <Segmented
                  label={t('settings.theme')}
                  value={settings.theme}
                  options={[
                    { value: 'auto', label: t('settings.themeAuto') },
                    { value: 'light', label: t('settings.themeLight') },
                    { value: 'dark', label: t('settings.themeDark') },
                  ]}
                  onValueChange={(theme) => update({ theme })}
                />
              </div>
              <span className="text-[13px] text-text-muted">{t('settings.markColor')}</span>
              <ColorChoice
                label={t('settings.markColor')}
                value={settings.markColor}
                onChange={(markColor) => update({ markColor })}
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-8">
            <div className="max-w-[460px]">
              <h1 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.02em] text-text">
                {t('welcome.trayTitle')}
              </h1>
              <p className="mt-3 text-[14px] leading-relaxed text-text-soft">
                {t('welcome.trayBody')}
              </p>
            </div>
            <TrayIllustration label="Captu" />
            <p className="text-[13px] leading-relaxed text-text-muted">{t('welcome.trayHint')}</p>
          </div>
        )}

        {step === 2 && (
          <div className="flex max-w-[520px] flex-col gap-6">
            <div>
              <h1 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.02em] text-text">
                {t('welcome.printTitle')}
              </h1>
              <p className="mt-3 text-[14px] leading-relaxed text-text-soft">
                {t('welcome.printBody')}
              </p>
            </div>
            <PrintScreenCard
              enabled={settings.shortcutArea === 'PrintScreen'}
              onChanged={() => update({})}
            />
          </div>
        )}

        {step === 3 && (
          <div className="max-w-[500px]">
            <h1 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.02em] text-text">
              {t('welcome.tryTitle')}
            </h1>
            <ol className="mt-6 flex flex-col gap-4">
              {[
                <>
                  {t('welcome.try1')} <Keys accelerator={settings.shortcutArea} />
                </>,
                t('welcome.try2'),
                <>
                  {t('welcome.try3')} <Keys accelerator="CommandOrControl+V" />
                </>,
              ].map((item, i) => (
                <li key={i} className="flex items-center gap-3 text-[14px] text-text">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-subtle font-mono text-[12px] text-text-soft">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ol>
            <label className="mt-8 flex items-center gap-3 border-t border-line pt-5 text-[14px] text-text">
              <Switch
                label={t('settings.autostart')}
                checked={autostart}
                onCheckedChange={setAutostart}
              />
              {t('welcome.autostart')}
            </label>
          </div>
        )}
      </main>

      <footer className="flex items-center justify-between border-t border-line px-8 py-4">
        {step > 0 ? (
          <Button variant="ghost" onClick={() => setStep(step - 1)}>
            {t('welcome.back')}
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => finish(false)}>
            {t('welcome.skip')}
          </Button>
        )}
        {step < 3 ? (
          <Button
            variant="primary"
            icon={<ArrowRight className="size-4" />}
            className="flex-row-reverse"
            onClick={() => setStep(step + 1)}
          >
            {step === 0 ? t('welcome.start') : t('welcome.next')}
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button onClick={() => finish(false)}>{t('welcome.toSettings')}</Button>
            <Button
              variant="primary"
              icon={<Camera className="size-4" />}
              onClick={() => finish(true)}
            >
              {t('welcome.tryNow')}
            </Button>
          </div>
        )}
      </footer>
    </div>
  )
}
