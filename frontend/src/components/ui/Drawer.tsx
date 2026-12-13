import { ModalFrame, type DialogProps } from './Dialog'

export function Drawer(props: DialogProps) {
  return <ModalFrame {...props} variant="drawer" />
}
