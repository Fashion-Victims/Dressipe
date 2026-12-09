import { Redirect } from 'expo-router';

// Entry point. US-01.3 replaces this with the auth/onboarding redirect logic.
export default function Index() {
  return <Redirect href="/welcome" />;
}
