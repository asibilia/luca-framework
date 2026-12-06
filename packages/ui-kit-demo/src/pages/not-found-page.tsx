import { Card, Notice } from '@alecsibilia/ui-kit/ui'

/**
 * Rendered for any path missing from the route table (in the browser and
 * in dev; the Worker answers unknown paths with 404 before rendering).
 */
export default function NotFoundPage() {
    return (
        <Card title="Page not found" tone="danger" testId="not-found-card">
            <Notice
                tone="warning"
                title="Nothing lives at this address"
                description="Use the navigation above to go back to a known page."
            />
        </Card>
    )
}
