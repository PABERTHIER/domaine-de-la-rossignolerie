const projectLocation = 'Chalonnes-sur-Loire'

export const projects = [
  {
    id: 'spring',
    images: [
      'spring01',
      'spring02',
      'spring03',
      'spring04',
      'spring05',
      'spring06',
    ],
  },
  {
    id: 'vineyards',
    location: projectLocation,
    images: [
      'vineyards01',
      'vineyards02',
      'vineyards03',
      'vineyards04',
      'vineyards05',
      'vineyards06',
      'vineyards07',
      'vineyards08',
      'vineyards09',
      'vineyards10',
    ],
  },
  {
    id: 'renovation',
    location: projectLocation,
    images: [
      'renovation01',
      'renovation02',
      'renovation03',
      'renovation04',
      'renovation05',
    ],
  },
  { id: 'chenin', location: projectLocation, images: ['chenin01'] },
] as const

export type ProjectId = (typeof projects)[number]['id']

// Register a project only when its page exists; keep the curated source order
const projectPaths: Partial<Record<ProjectId, string>> = {
  spring: '/photos/spring',
  vineyards: '/photos/vineyards',
  renovation: '/photos/renovation',
  chenin: '/photos/chenin',
}

export const galleryProjects = projects.flatMap(project => {
  const path = projectPaths[project.id]

  return path ? [{ ...project, path }] : []
})

export const homePhotos = ['cellar', 'vineyard-hills', 'pruned-vines'] as const
