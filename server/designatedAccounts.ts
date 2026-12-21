import { reservedId } from "./adminKey";

type Identity = {openId:string; email:string|null; loginMethod:string|null};
export function designation(user?: Identity | null) {
  if (!user?.email || !user.openId.startsWith("ghop:") ||
      !/^otp:[a-f0-9]{32}:[a-f0-9]{24}$/.test(user.loginMethod ?? "")) return;
  switch (reservedId(user.email)) {
    case "principal-daniel": return "Apostle Daniel Kaching";
    case "principal-pway":
    case "principal-ministry": return "Pastor Phiwe";
    case "technical-ghop": return "Technical administrator";
  }
}
