import parser from '@typescript-eslint/parser'

const key = node => node.key.name ?? node.key.value

const itemPath = {
  create(context) {
    return {
      Property(node) {
        if (key(node) !== '$item') return
        const param = node.parent.parent
        const params = param.parent?.parent
        if (param.type !== 'Property' || params?.type !== 'Property' || key(params) !== 'params') return
        if (!params.parent.properties.some(p => p.type === 'Property' && key(p) === 'action')) return
        if (!/^(path|.*Path)$/.test(key(param))) {
          context.report({ node, message: '$item in action params returns a state path. Name the param path or *Path, or use $index and read the row in update.' })
        }
      },
    }
  },
}

function isRenderer(node) {
  return node?.type === 'CallExpression' &&
    (node.callee.name === 'renderer' || node.callee.callee?.name === 'rendererFor')
}

const typedRender = {
  create(context) {
    return {
      'CallExpression > MemberExpression.callee'(node) {
        const method = node.property.name ?? node.property.value
        if (method !== 'tree' && method !== 'render') return
        const receiver = node.object
        if (receiver.type === 'Identifier') {
          let scope = context.sourceCode.getScope(receiver)
          while (scope && !scope.set.has(receiver.name)) scope = scope.upper
          if (!isRenderer(scope?.set.get(receiver.name)?.defs[0]?.node.init)) return
        } else if (!isRenderer(receiver)) return
        context.report({ node, message: `Use ${method}Result and handle the tagged RenderError instead of throwing.` })
      },
    }
  },
}

const schemaAction = {
  create(context) {
    return {
      'ObjectExpression > Property'(node) {
        if (!['ArrowFunctionExpression', 'FunctionExpression'].includes(node.value.type)) return
        const registry = node.parent.parent
        if (registry.type === 'Property' ? key(registry) === 'actions' :
          registry.type === 'VariableDeclarator' && (registry.id.name === 'actions' ||
            registry.id.typeAnnotation?.typeAnnotation.typeName?.name === 'Actions')) {
          context.report({ node, message: 'Wrap the factory in action(schema, makeMessage) to report InvalidActionParams. Use a static message for no params.' })
        }
      },
    }
  },
}

export default [
  { ignores: ['repos/**', 'dist/**'] },
  {
    files: ['{src,demo,tests}/**/*.ts'],
    languageOptions: { parser },
    plugins: { renderer: { rules: { itemPath, typedRender, schemaAction } } },
    rules: { 'renderer/itemPath': 'error' },
  },
  // Compatibility tests deliberately exercise throwing methods and raw factories.
  {
    files: ['{src,demo}/**/*.ts'],
    rules: { 'renderer/typedRender': 'error', 'renderer/schemaAction': 'error' },
  },
]
