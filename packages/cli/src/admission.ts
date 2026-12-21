import process from "node:process";
import { validateAdmissionPacket, admitProjectControls } from "@topshelf-os/contracts/project-admission";

export async function runAdmission(args: readonly string[]): Promise<void> {
  if (args.length !== 2 || !["inspect","gate"].includes(args[0]!)) throw new Error("Usage: tos admission inspect|gate <canonical-tos-directory>");
  try {
    if (args[0] === "inspect") {
      const packet = await validateAdmissionPacket(process.cwd(), args[1]!);
      console.log(JSON.stringify({ status: "VALIDATED_DRAFT", packet, phaseRelease: false, runtimeGrant: false, promotion: false }));
    } else {
      console.log(JSON.stringify(await admitProjectControls(process.cwd(), args[1]!)));
    }
  } catch (error) {
    console.log(JSON.stringify({ status: "HOLD", reason: error instanceof Error ? error.message : String(error), phaseRelease: false, runtimeGrant: false, promotion: false }));
    process.exitCode = 1;
  }
}
