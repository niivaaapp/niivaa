import { getSmartSchoolUserContext } from './access-actions'
import SmartSchoolHubClient from './SmartSchoolHubClient'

export const dynamic = 'force-dynamic'

export default async function SchoolAdministrationPage() {
    const userContext = await getSmartSchoolUserContext()
    return <SmartSchoolHubClient userContext={userContext} />
}