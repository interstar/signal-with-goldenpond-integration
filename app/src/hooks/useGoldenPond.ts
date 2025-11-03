import { useStores } from "./useStores"

export const useGoldenPond = () => {
  const { goldenPondStore } = useStores()
  return goldenPondStore
}

