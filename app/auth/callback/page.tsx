import ReturnHome from './ReturnHome'

// The outer Access component consumes a valid one-use code or fragment only after
// the user has chosen a new password. No callback goes into the offline shell.
export const dynamic = 'force-dynamic'
export default function Callback() {
  return <ReturnHome />
}
