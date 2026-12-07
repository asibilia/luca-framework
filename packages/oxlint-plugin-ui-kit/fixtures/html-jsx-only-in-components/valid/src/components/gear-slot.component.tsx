/** @jsxImportSource @alecsibilia/ui-kit/ui/html */
import type { JSX } from "@alecsibilia/ui-kit/ui/html";

export const GearSlot = (props: { label: string }): JSX.Element => (
    <span class="gear-slot">{props.label}</span>
);
