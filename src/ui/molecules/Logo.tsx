import logoDark from '../../../assets/brand/captu-logo-dark.svg'
import logoLight from '../../../assets/brand/captu-logo-light.svg'

export const Logo = ({ height = 32 }: { height?: number }) => (
  <>
    <img src={logoLight} alt="Captu" style={{ height }} draggable={false} className="dark:hidden" />
    <img
      src={logoDark}
      alt="Captu"
      style={{ height }}
      draggable={false}
      className="hidden dark:block"
    />
  </>
)
