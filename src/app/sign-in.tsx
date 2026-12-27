import { useLocalSearchParams } from "expo-router";
import { SignIn } from "@/features/account/sign-in";

export default function SignInRoute() {
  const { step } = useLocalSearchParams<{ step?: string }>();
  return <SignIn verifying={step === "code"} />;
}
