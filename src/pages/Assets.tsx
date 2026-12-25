import { PageHeader } from '../ui/ui'
import { Accounts } from './Accounts'

export function Assets() {
  return (
    <>
      <PageHeader title="Vermögen" />
      <div className="space-y-4">
        <Accounts />
      </div>
    </>
  )
}
