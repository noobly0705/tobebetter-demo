/// <reference types="vite/client" />

type BeforeInstallPromptChoiceResult = {
  outcome: 'accepted' | 'dismissed'
  platform: string
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<BeforeInstallPromptChoiceResult>
}

