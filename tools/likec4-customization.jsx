// Diagram-app customisation for `likec4 build --customization`: hide element tag markers, which repeat
// what the attack-view colours already say and turn into a row of coloured stripes on busy views.
import { createCustomization, customizeComponents } from 'likec4/react'

export default createCustomization({
  components: customizeComponents(({ wrap }) => ({
    LikeC4Diagram: wrap(({ Original, ...props }) => <Original {...props} enableElementTags={false} />),
  })),
})
