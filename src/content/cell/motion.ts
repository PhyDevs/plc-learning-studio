import type { Command } from "../../simulation/cell/motion";

export const commandHelp: Record<Command, string> = {
  MC_Power:
    "Toggle enable. Removing power cancels motion and engages an ideal hold. Referencing survives power toggles in this exercise.",
  MC_Home:
    "Seek the known zero datum. Motion must settle before the model reports referenced. Physical switch search and encoder index capture are omitted.",
  MC_MoveAbsolute:
    "Move to a fixed coordinate. Try repeating the command and compare it with a relative move.",
  MC_MoveRelative:
    "Add the signed offset to the measured start position. Small offsets can disappear into encoder quantization or cross a travel limit.",
  MC_MoveVelocity:
    "Accelerate to the signed speed and hold it. In velocity keeps the command active. Request a stop before reaching the travel limit.",
  MC_Stop:
    "Replace the trajectory with a deceleration ramp from commanded speed. Initial acceleration resets to zero. Leave space for the ramp and tracking lag.",
  MC_Reset:
    "Clear a latched drive fault after removing the disturbance. Restore power and reference again. The original move is discarded.",
};
export const experiments = [
  [
    "01 · Compare profiles",
    "Home the linear slide, then move to 0.30 m. Compare the acceleration plot with S-curve on and off over the same trip back to zero. The S-curve ramps acceleration. A short move may never reach the selected speed.",
  ],
  [
    "02 · Find the torque ceiling",
    "Set a 0.20 N·m torque ceiling, then repeat the move with higher load. Check where torque flattens and following error grows. Reducing the acceleration can help unless friction consumes the available torque at cruise.",
  ],
  [
    "03 · Test the feedback path",
    "Disable position correction before a move and introduce a brief jam at low speed. Feedforward alone cannot remove the position offset. Reconnect feedback and observe recovery, or reset if the error limit was exceeded.",
  ],
  [
    "04 · Reference versus position",
    "In rotary mode, compare two 1 rad relative moves with two 1 rad absolute moves. Change counts per revolution and inspect the feedback quantum. The origin belongs to the machine, not the encoder disc.",
  ],
  [
    "05 · Estimate a stop",
    "Start a velocity move at quarter playback speed. Issue MC_Stop during cruise. Compare actual distance after the request with v²/(2d). Jerk limits, a sampled command and finite torque change the outcome.",
  ],
];
