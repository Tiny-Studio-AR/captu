import logoDark from '../../../assets/brand/captu-logo-dark.svg'
import logoLight from '../../../assets/brand/captu-logo-light.svg'

export const Logo = ({ height = 32 }: { height?: number }) => (
  <picture>
    <source srcSet={logoDark} media="(prefers-color-scheme: dark)" />
    <img src={logoLight} alt="Captu" style={{ height }} draggable={false} />
  </picture>
)
