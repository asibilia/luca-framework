/** @jsxImportSource @alecsibilia/ui-kit/ui/html */
export const A = () => <div class="gear-slot">slot</div>;
export const B = () => <div style="color: red">slot</div>; // expect
export const C = () => <div className="gear-slot">slot</div>; // expect
