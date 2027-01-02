const CARD = "#c89a63";
const SIDE = "#b58650";
const FLAP = "#dab27f";
const INSIDE = "#7d5a31";
const TAPE = "#efe1c6";

const BOX = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 176 132">
<path d="M34 50 88 32l54 18-54 18z" fill="${INSIDE}"/>
<path d="M34 50v52l54 20V68z" fill="${CARD}"/>
<path d="M142 50v52l-54 20V68z" fill="${SIDE}"/>
<path d="M34 50 88 68 70 86 14 67z" fill="${FLAP}"/>
<path d="M142 50 88 68l18 18 56-19z" fill="${CARD}"/>
<path d="M34 50 88 32 74 16 20 33z" fill="${CARD}"/>
<path d="M142 50 88 32l14-16 54 17z" fill="${FLAP}"/>
<path d="M50 84v12l16 6V90z" fill="${TAPE}"/>
</svg>`;

/** A cardboard box, open. */
export const Box = () => <image style={{ width: 176, height: 132 }} src={BOX} />;
