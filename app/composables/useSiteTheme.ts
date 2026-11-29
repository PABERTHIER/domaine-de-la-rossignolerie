type SiteTheme = 'light' | 'dark'

export function useSiteTheme() {
  const savedTheme = useCookie<SiteTheme | null>('rossignolerie-theme', {
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    decode: value => (value === 'light' || value === 'dark' ? value : null),
  })

  const theme = useState<SiteTheme | null>('site-theme', () =>
    savedTheme.value === 'light' || savedTheme.value === 'dark'
      ? savedTheme.value
      : null
  )

  function setTheme(value: SiteTheme | null) {
    theme.value = value
    savedTheme.value = value
  }

  return { theme, setTheme }
}
