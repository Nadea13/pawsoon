import { redirect } from 'next/navigation'

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) v.forEach((item) => qs.append(k, item))
    else if (typeof v === 'string') qs.set(k, v)
  }
  const query = qs.toString()
  redirect(query ? `/create-shop?${query}` : '/create-shop')
}
