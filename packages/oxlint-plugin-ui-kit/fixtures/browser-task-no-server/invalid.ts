export const save = () => fetch('/_server/planner/save') // expect
export const list = () => fetch('/api/plans') // expect
export const relative = () => window.fetch(`plans/${1}`) // expect
export const beacon = () => navigator.sendBeacon('/log', 'x') // expect
export const inline = () => new XMLHttpRequest().open('GET', '/_server/plan') // expect
export const named = () => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', './save') // expect
    return xhr
}
export const ownHost = () => fetch('https://app.example.com/_server/plan') // expect
