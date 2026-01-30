'use client'

import { useState, useEffect, useCallback } from 'react'
import { getApiUrl } from '../lib/config'

interface TreeNode {
  name: string
  children: TreeNode[]
}

// ユニークIDを生成
let nodeIdCounter = 0
const generateNodeId = () => `node-${++nodeIdCounter}-${Date.now()}`

interface TreeNodeWithId extends TreeNode {
  _id: string
  children: TreeNodeWithId[]
}

// ノードにIDを付与
const addIdsToTree = (nodes: TreeNode[]): TreeNodeWithId[] => {
  return nodes.map(node => ({
    ...node,
    _id: generateNodeId(),
    children: addIdsToTree(node.children || [])
  }))
}

// ノードからIDを削除
const removeIdsFromTree = (nodes: TreeNodeWithId[]): TreeNode[] => {
  return nodes.map(node => ({
    name: node.name,
    children: removeIdsFromTree(node.children || [])
  }))
}

// ツリーの最大深さを計算
const getMaxDepth = (nodes: TreeNodeWithId[], currentDepth: number = 1): number => {
  let maxDepth = currentDepth
  nodes.forEach(node => {
    if (node.children && node.children.length > 0) {
      const childDepth = getMaxDepth(node.children, currentDepth + 1)
      maxDepth = Math.max(maxDepth, childDepth)
    }
  })
  return maxDepth
}

// 階層範囲を指定してツリーをテキスト形式に変換
const generateTreeTextWithRange = (
  nodes: TreeNodeWithId[],
  minDepth: number = 1,
  maxDepth: number = Infinity
): string => {
  let result = ''
  
  // N階層目のノードを取得
  const getNodesAtDepth = (
    nodes: TreeNodeWithId[],
    targetDepth: number,
    currentDepth: number = 1,
    path: TreeNodeWithId[] = []
  ): { node: TreeNodeWithId; path: TreeNodeWithId[] }[] => {
    if (currentDepth === targetDepth) {
      return nodes.map(node => ({ node, path }))
    }
    
    const results: { node: TreeNodeWithId; path: TreeNodeWithId[] }[] = []
    nodes.forEach(node => {
      if (node.children && node.children.length > 0) {
        results.push(...getNodesAtDepth(node.children, targetDepth, currentDepth + 1, [...path, node]))
      }
    })
    return results
  }
  
  // minDepth階層のノードを取得
  const startNodes = getNodesAtDepth(nodes, minDepth)
  
  // 各開始ノードからテキストを生成
  startNodes.forEach((item, rootIndex) => {
    const isLastRoot = rootIndex === startNodes.length - 1
    
    // パスを表示（オプション：親ノードのパスを表示）
    if (item.path.length > 0) {
      result += `[${item.path.map(p => p.name).join(' > ')}]\n`
    }
    
    // ルートノード名
    result += item.node.name + '\n'
    
    // 子ノードを処理（maxDepth - minDepth 階層分）
    const remainingDepth = maxDepth - minDepth
    if (item.node.children && item.node.children.length > 0 && remainingDepth > 0) {
      result += renderChildrenWithDepth(item.node.children, '', 1, remainingDepth)
    }
    
    // ルートノード間に空行を追加（最後以外）
    if (!isLastRoot) {
      result += '\n'
    }
  })
  
  return result
}

// 深さ制限付きで子ノードを再帰的にレンダリング
const renderChildrenWithDepth = (
  nodes: TreeNodeWithId[],
  prefix: string,
  currentDepth: number,
  maxDepth: number
): string => {
  if (currentDepth > maxDepth) return ''
  
  let result = ''
  
  nodes.forEach((node, index) => {
    const isLast = index === nodes.length - 1
    const connector = isLast ? '└── ' : '├── '
    result += prefix + connector + node.name + '\n'
    
    if (node.children && node.children.length > 0 && currentDepth < maxDepth) {
      const newPrefix = prefix + (isLast ? '    ' : '│   ')
      result += renderChildrenWithDepth(node.children, newPrefix, currentDepth + 1, maxDepth)
    }
  })
  
  return result
}

// 従来の全階層テキスト生成（後方互換性のため）
const generateTreeText = (nodes: TreeNodeWithId[]): string => {
  return generateTreeTextWithRange(nodes, 1, Infinity)
}

// ツリーノードコンポーネント
function TreeNodeItem({
  node,
  depth,
  onUpdate,
  onDelete,
  onAddChild,
  onAddSibling,
  expandedNodes,
  toggleExpanded
}: {
  node: TreeNodeWithId
  depth: number
  onUpdate: (id: string, name: string) => void
  onDelete: (id: string) => void
  onAddChild: (parentId: string) => void
  onAddSibling: (nodeId: string) => void
  expandedNodes: Set<string>
  toggleExpanded: (id: string) => void
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState(node.name)
  const hasChildren = node.children && node.children.length > 0
  const isExpanded = expandedNodes.has(node._id)

  const handleSubmit = () => {
    if (editName.trim()) {
      onUpdate(node._id, editName.trim())
    } else {
      setEditName(node.name)
    }
    setIsEditing(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit()
    } else if (e.key === 'Escape') {
      setEditName(node.name)
      setIsEditing(false)
    }
  }

  return (
    <div className="tree-node" style={{ marginLeft: depth * 24 }}>
      <div className="node-row">
        <button
          className="expand-btn"
          onClick={() => toggleExpanded(node._id)}
          style={{ visibility: hasChildren ? 'visible' : 'hidden' }}
        >
          {isExpanded ? '▼' : '▶'}
        </button>
        
        {isEditing ? (
          <input
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={handleSubmit}
            onKeyDown={handleKeyDown}
            className="node-input"
            autoFocus
          />
        ) : (
          <span className="node-name" onDoubleClick={() => setIsEditing(true)}>
            {node.name}
          </span>
        )}
        
        <div className="node-actions">
          <button
            className="action-btn edit-btn"
            onClick={() => setIsEditing(true)}
            title="編集"
          >
            ✏️
          </button>
          <button
            className="action-btn add-btn"
            onClick={() => onAddChild(node._id)}
            title="子ノードを追加"
          >
            ➕
          </button>
          <button
            className="action-btn sibling-btn"
            onClick={() => onAddSibling(node._id)}
            title="同階層にノードを追加"
          >
            ↪️
          </button>
          <button
            className="action-btn delete-btn"
            onClick={() => onDelete(node._id)}
            title="削除"
          >
            🗑️
          </button>
        </div>
      </div>
      
      {hasChildren && isExpanded && (
        <div className="children">
          {node.children.map((child) => (
            <TreeNodeItem
              key={child._id}
              node={child}
              depth={depth + 1}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onAddChild={onAddChild}
              onAddSibling={onAddSibling}
              expandedNodes={expandedNodes}
              toggleExpanded={toggleExpanded}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default function TreeEditorPage() {
  const [treeData, setTreeData] = useState<TreeNodeWithId[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set())
  const [hasChanges, setHasChanges] = useState(false)
  const [showTextExport, setShowTextExport] = useState(false)
  const [copySuccess, setCopySuccess] = useState(false)
  const [depthMin, setDepthMin] = useState(1)
  const [depthMax, setDepthMax] = useState(999)
  const [treeMaxDepth, setTreeMaxDepth] = useState(1)

  const API_URL = getApiUrl()

  // ツリーデータを取得
  const fetchTree = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const response = await fetch(`${API_URL}/api/tree`)
      if (!response.ok) {
        throw new Error('ツリーデータの取得に失敗しました')
      }
      const data = await response.json()
      // 「フリーワード検索履歴」カテゴリはツリーエディタに表示しない
      const filteredData = data.filter((node: { name: string }) => node.name !== 'フリーワード検索履歴')
      const treeWithIds = addIdsToTree(filteredData)
      setTreeData(treeWithIds)
      
      // 最大深度を計算
      const maxDepth = getMaxDepth(treeWithIds)
      setTreeMaxDepth(maxDepth)
      setDepthMax(maxDepth)
      
      // 最初のレベルを展開
      const initialExpanded = new Set<string>()
      treeWithIds.forEach(node => initialExpanded.add(node._id))
      setExpandedNodes(initialExpanded)
      setHasChanges(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'エラーが発生しました')
    } finally {
      setLoading(false)
    }
  }, [API_URL])

  useEffect(() => {
    fetchTree()
  }, [fetchTree])

  // ツリーを保存
  const saveTree = async () => {
    try {
      setSaving(true)
      setError('')
      setSuccess('')
      
      // 保存前に元のデータから「フリーワード検索履歴」を取得して保持
      const originalResponse = await fetch(`${API_URL}/api/tree`)
      const originalData = await originalResponse.json()
      const freewordHistory = originalData.find((node: { name: string }) => node.name === 'フリーワード検索履歴')
      
      const dataToSave = removeIdsFromTree(treeData)
      // 「フリーワード検索履歴」があれば追加
      if (freewordHistory) {
        dataToSave.push(freewordHistory)
      }
      
      const response = await fetch(`${API_URL}/api/tree/update`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(dataToSave),
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || '保存に失敗しました')
      }
      
      setSuccess('ツリーデータを保存しました！')
      setHasChanges(false)
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  // ノードを更新
  const updateNode = (id: string, name: string) => {
    const updateInTree = (nodes: TreeNodeWithId[]): TreeNodeWithId[] => {
      return nodes.map(node => {
        if (node._id === id) {
          return { ...node, name }
        }
        return {
          ...node,
          children: updateInTree(node.children)
        }
      })
    }
    setTreeData(updateInTree(treeData))
    setHasChanges(true)
  }

  // ノードを削除
  const deleteNode = (id: string) => {
    if (!confirm('このノードとすべての子ノードを削除しますか？')) {
      return
    }
    
    const deleteFromTree = (nodes: TreeNodeWithId[]): TreeNodeWithId[] => {
      return nodes
        .filter(node => node._id !== id)
        .map(node => ({
          ...node,
          children: deleteFromTree(node.children)
        }))
    }
    setTreeData(deleteFromTree(treeData))
    setHasChanges(true)
  }

  // 子ノードを追加
  const addChild = (parentId: string) => {
    const newNode: TreeNodeWithId = {
      _id: generateNodeId(),
      name: '',
      children: []
    }
    
    const addToTree = (nodes: TreeNodeWithId[]): TreeNodeWithId[] => {
      return nodes.map(node => {
        if (node._id === parentId) {
          return {
            ...node,
            children: [...node.children, newNode]
          }
        }
        return {
          ...node,
          children: addToTree(node.children)
        }
      })
    }
    
    setTreeData(addToTree(treeData))
    setExpandedNodes(prev => new Set([...prev, parentId]))
    setHasChanges(true)
  }

  // 同階層（兄弟）ノードを追加
  const addSibling = (nodeId: string) => {
    const newNode: TreeNodeWithId = {
      _id: generateNodeId(),
      name: '',
      children: []
    }
    
    // ルートレベルかどうかチェック
    const isRootNode = treeData.some(node => node._id === nodeId)
    
    if (isRootNode) {
      // ルートレベルの場合、同じルートレベルに追加
      const nodeIndex = treeData.findIndex(node => node._id === nodeId)
      const newTreeData = [...treeData]
      newTreeData.splice(nodeIndex + 1, 0, newNode)
      setTreeData(newTreeData)
    } else {
      // 子ノードの場合、親を見つけてその子として追加
      const addToParent = (nodes: TreeNodeWithId[]): TreeNodeWithId[] => {
        return nodes.map(node => {
          const childIndex = node.children.findIndex(child => child._id === nodeId)
          if (childIndex !== -1) {
            const newChildren = [...node.children]
            newChildren.splice(childIndex + 1, 0, newNode)
            return {
              ...node,
              children: newChildren
            }
          }
          return {
            ...node,
            children: addToParent(node.children)
          }
        })
      }
      setTreeData(addToParent(treeData))
    }
    setHasChanges(true)
  }

  // ルートノードを追加
  const addRootNode = () => {
    const newNode: TreeNodeWithId = {
      _id: generateNodeId(),
      name: '新しいカテゴリ',
      children: []
    }
    setTreeData([...treeData, newNode])
    setHasChanges(true)
  }

  // 展開/折りたたみを切り替え
  const toggleExpanded = (id: string) => {
    setExpandedNodes(prev => {
      const newSet = new Set(prev)
      if (newSet.has(id)) {
        newSet.delete(id)
      } else {
        newSet.add(id)
      }
      return newSet
    })
  }

  // すべて展開
  const expandAll = () => {
    const getAllIds = (nodes: TreeNodeWithId[]): string[] => {
      return nodes.flatMap(node => [
        node._id,
        ...getAllIds(node.children)
      ])
    }
    setExpandedNodes(new Set(getAllIds(treeData)))
  }

  // すべて折りたたみ
  const collapseAll = () => {
    setExpandedNodes(new Set())
  }

  // テキスト形式でコピー
  const copyTreeAsText = async () => {
    const text = generateTreeText(treeData)
    try {
      await navigator.clipboard.writeText(text)
      setCopySuccess(true)
      setTimeout(() => setCopySuccess(false), 2000)
    } catch (err) {
      // フォールバック: テキストエリアを使用
      const textArea = document.createElement('textarea')
      textArea.value = text
      document.body.appendChild(textArea)
      textArea.select()
      document.execCommand('copy')
      document.body.removeChild(textArea)
      setCopySuccess(true)
      setTimeout(() => setCopySuccess(false), 2000)
    }
  }

  // テキスト出力を取得（階層範囲指定）
  const getTreeText = () => generateTreeTextWithRange(treeData, depthMin, depthMax)

  return (
    <div className="container">
      <header className="header">
        <h1>🌳 ツリーエディタ</h1>
        <p>気分ツリーのデータを編集できます</p>
      </header>

      <div className="editor-section">
        <div className="toolbar">
          <div className="toolbar-left">
            <button className="btn btn-secondary" onClick={addRootNode}>
              ➕ ルートノードを追加
            </button>
            <button className="btn btn-secondary" onClick={expandAll}>
              📂 すべて展開
            </button>
            <button className="btn btn-secondary" onClick={collapseAll}>
              📁 すべて折りたたみ
            </button>
            <button 
              className="btn btn-secondary" 
              onClick={() => setShowTextExport(!showTextExport)}
            >
              📝 テキスト出力
            </button>
          </div>
          <div className="toolbar-right">
            {hasChanges && (
              <span className="unsaved-indicator">● 未保存の変更があります</span>
            )}
            <button 
              className="btn btn-primary" 
              onClick={saveTree}
              disabled={saving || !hasChanges}
            >
              {saving ? '保存中...' : '💾 保存'}
            </button>
            <button className="btn btn-secondary" onClick={fetchTree}>
              🔄 リロード
            </button>
          </div>
        </div>

        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}

        {loading ? (
          <div className="loading">読み込み中...</div>
        ) : (
          <div className="tree-container">
            {treeData.length === 0 ? (
              <div className="empty-state">
                <p>ツリーデータがありません</p>
                <button className="btn btn-primary" onClick={addRootNode}>
                  最初のノードを追加
                </button>
              </div>
            ) : (
              treeData.map((node) => (
                <TreeNodeItem
                  key={node._id}
                  node={node}
                  depth={0}
                  onUpdate={updateNode}
                  onDelete={deleteNode}
                  onAddChild={addChild}
                  onAddSibling={addSibling}
                  expandedNodes={expandedNodes}
                  toggleExpanded={toggleExpanded}
                />
              ))
            )}
          </div>
        )}

        {showTextExport && (
          <div className="text-export-section">
            <div className="text-export-header">
              <h3>📝 テキスト形式で出力</h3>
              <button 
                className={`btn ${copySuccess ? 'btn-success' : 'btn-primary'}`}
                onClick={copyTreeAsText}
              >
                {copySuccess ? '✓ コピーしました！' : '📋 クリップボードにコピー'}
              </button>
            </div>
            
            <div className="depth-controls">
              <div className="depth-input-group">
                <label>表示階層:</label>
                <input
                  type="number"
                  min={1}
                  max={treeMaxDepth}
                  value={depthMin}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(parseInt(e.target.value) || 1, depthMax))
                    setDepthMin(val)
                  }}
                  className="depth-input"
                />
                <span className="depth-separator">〜</span>
                <input
                  type="number"
                  min={depthMin}
                  max={treeMaxDepth}
                  value={depthMax}
                  onChange={(e) => {
                    const val = Math.max(depthMin, parseInt(e.target.value) || treeMaxDepth)
                    setDepthMax(val)
                  }}
                  className="depth-input"
                />
                <span className="depth-label">階層目</span>
              </div>
              <div className="depth-info">
                <span>ツリーの最大深さ: {treeMaxDepth} 階層</span>
                <div className="depth-presets">
                  <button 
                    className="preset-btn"
                    onClick={() => { setDepthMin(1); setDepthMax(treeMaxDepth); }}
                  >
                    全階層
                  </button>
                  <button 
                    className="preset-btn"
                    onClick={() => { setDepthMin(1); setDepthMax(3); }}
                  >
                    1〜3
                  </button>
                  <button 
                    className="preset-btn"
                    onClick={() => { setDepthMin(1); setDepthMax(5); }}
                  >
                    1〜5
                  </button>
                  <button 
                    className="preset-btn"
                    onClick={() => { setDepthMin(2); setDepthMax(4); }}
                  >
                    2〜4
                  </button>
                </div>
              </div>
            </div>
            
            <pre className="text-preview">
              {getTreeText()}
            </pre>
          </div>
        )}

        <div className="help-section">
          <h3>📖 使い方</h3>
          <ul>
            <li><strong>ダブルクリック</strong>: ノード名を編集</li>
            <li><strong>✏️</strong>: ノード名を編集</li>
            <li><strong>➕</strong>: 子ノードを追加</li>
            <li><strong>🗑️</strong>: ノードを削除（子ノードも削除されます）</li>
            <li><strong>▶ / ▼</strong>: 子ノードの展開/折りたたみ</li>
            <li><strong>📝 テキスト出力</strong>: ツリー構造をテキスト形式でコピー</li>
          </ul>
        </div>
      </div>

      <style jsx>{`
        .editor-section {
          background: white;
          border-radius: 16px;
          padding: 30px;
          margin-bottom: 30px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
        }

        .toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 24px;
          padding-bottom: 16px;
          border-bottom: 2px solid #f0f0f0;
        }

        .toolbar-left, .toolbar-right {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }

        .unsaved-indicator {
          color: #f59e0b;
          font-weight: 600;
          font-size: 0.9rem;
        }

        .btn {
          padding: 10px 20px;
          border: none;
          border-radius: 8px;
          font-size: 0.9rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.3s;
          -webkit-tap-highlight-color: transparent;
        }

        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .btn-primary {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
        }

        .btn-primary:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
        }

        .btn-secondary {
          background: #f5f5f5;
          color: #666;
        }

        .btn-secondary:hover:not(:disabled) {
          background: #e0e0e0;
        }

        .success {
          background: #d1fae5;
          color: #065f46;
          padding: 16px;
          border-radius: 8px;
          margin-bottom: 20px;
          border-left: 4px solid #10b981;
        }

        .tree-container {
          min-height: 400px;
          max-height: 70vh;
          overflow-y: auto;
          padding: 16px;
          background: #fafafa;
          border-radius: 12px;
          border: 1px solid #e5e5e5;
          -webkit-overflow-scrolling: touch;
        }

        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 60px 20px;
          color: #666;
        }

        .empty-state p {
          margin-bottom: 20px;
          font-size: 1.1rem;
        }

        .text-export-section {
          margin-top: 24px;
          padding: 20px;
          background: #1e1e2e;
          border-radius: 12px;
          border: 1px solid #313244;
        }

        .text-export-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
          flex-wrap: wrap;
          gap: 12px;
        }

        .text-export-header h3 {
          color: #cdd6f4;
          font-size: 1rem;
          margin: 0;
        }

        .depth-controls {
          background: #181825;
          padding: 16px;
          border-radius: 8px;
          margin-bottom: 16px;
        }

        .depth-input-group {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 12px;
          flex-wrap: wrap;
        }

        .depth-input-group label {
          color: #cdd6f4;
          font-weight: 600;
        }

        .depth-input {
          width: 70px;
          padding: 8px 12px;
          border: 2px solid #45475a;
          border-radius: 6px;
          background: #1e1e2e;
          color: #cdd6f4;
          font-size: 16px;
          text-align: center;
        }

        .depth-input:focus {
          outline: none;
          border-color: #89b4fa;
        }

        .depth-separator {
          color: #6c7086;
          font-size: 1.2rem;
        }

        .depth-label {
          color: #a6adc8;
          font-size: 0.9rem;
        }

        .depth-info {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .depth-info > span {
          color: #6c7086;
          font-size: 0.85rem;
        }

        .depth-presets {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .preset-btn {
          padding: 6px 12px;
          border: 1px solid #45475a;
          border-radius: 4px;
          background: #313244;
          color: #cdd6f4;
          font-size: 0.8rem;
          cursor: pointer;
          transition: all 0.2s;
          -webkit-tap-highlight-color: transparent;
        }

        .preset-btn:hover {
          background: #45475a;
          border-color: #89b4fa;
        }

        .text-preview {
          background: #11111b;
          color: #a6e3a1;
          padding: 20px;
          border-radius: 8px;
          font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
          font-size: 0.9rem;
          line-height: 1.6;
          overflow-x: auto;
          white-space: pre;
          margin: 0;
          max-height: 400px;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
        }

        .btn-success {
          background: #10b981;
          color: white;
        }

        .help-section {
          margin-top: 24px;
          padding: 20px;
          background: #f8f9fa;
          border-radius: 12px;
          border: 1px solid #e9ecef;
        }

        .help-section h3 {
          color: #667eea;
          margin-bottom: 12px;
          font-size: 1rem;
        }

        .help-section ul {
          list-style: none;
          padding: 0;
          margin: 0;
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: 8px;
        }

        .help-section li {
          font-size: 0.9rem;
          color: #555;
          padding: 4px 0;
        }

        /* タブレット用 */
        @media (max-width: 1024px) {
          .editor-section {
            padding: 20px;
          }
          
          .toolbar {
            flex-direction: column;
            align-items: stretch;
            gap: 12px;
          }
          
          .toolbar-left, .toolbar-right {
            justify-content: center;
          }
        }

        /* スマホ用 */
        @media (max-width: 768px) {
          .editor-section {
            padding: 14px;
            border-radius: 12px;
          }
          
          .toolbar {
            gap: 10px;
            padding-bottom: 12px;
            margin-bottom: 16px;
          }
          
          .toolbar-left, .toolbar-right {
            width: 100%;
            gap: 8px;
          }
          
          .btn {
            padding: 10px 12px;
            font-size: 0.8rem;
            flex: 1;
            min-width: 0;
          }
          
          .tree-container {
            min-height: 300px;
            max-height: 50vh;
            padding: 10px;
            border-radius: 10px;
          }
          
          .text-export-section {
            padding: 14px;
            border-radius: 10px;
          }
          
          .text-export-header {
            flex-direction: column;
            align-items: flex-start;
          }
          
          .text-export-header .btn {
            width: 100%;
          }
          
          .depth-controls {
            padding: 12px;
          }
          
          .depth-input-group {
            gap: 8px;
          }
          
          .depth-input {
            width: 60px;
            padding: 8px;
          }
          
          .depth-presets {
            width: 100%;
            justify-content: flex-start;
          }
          
          .preset-btn {
            flex: 1;
            text-align: center;
            padding: 8px 6px;
          }
          
          .text-preview {
            padding: 14px;
            font-size: 0.8rem;
            max-height: 300px;
          }
          
          .help-section {
            padding: 14px;
          }
          
          .help-section ul {
            grid-template-columns: 1fr;
            gap: 6px;
          }
          
          .help-section li {
            font-size: 0.85rem;
          }
        }

        /* 小さいスマホ用 */
        @media (max-width: 480px) {
          .editor-section {
            padding: 10px;
          }
          
          .btn {
            padding: 8px 10px;
            font-size: 0.75rem;
          }
          
          .toolbar-left {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
          }
          
          .toolbar-right {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
          }
          
          .unsaved-indicator {
            grid-column: 1 / -1;
            text-align: center;
            font-size: 0.8rem;
          }
        }

        /* タッチデバイス用 */
        @media (hover: none) {
          .btn-primary:hover:not(:disabled),
          .btn-secondary:hover:not(:disabled),
          .preset-btn:hover {
            transform: none;
          }
        }
      `}</style>

      <style jsx global>{`
        .tree-node {
          user-select: none;
        }

        .node-row {
          display: flex;
          align-items: center;
          padding: 8px 12px;
          margin: 4px 0;
          background: white;
          border-radius: 8px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
          transition: all 0.2s;
        }

        .node-row:hover {
          box-shadow: 0 3px 8px rgba(0, 0, 0, 0.15);
        }

        .expand-btn {
          background: none;
          border: none;
          cursor: pointer;
          font-size: 10px;
          color: #666;
          width: 24px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 4px;
          transition: background 0.2s;
          flex-shrink: 0;
          -webkit-tap-highlight-color: transparent;
        }

        .expand-btn:hover {
          background: #f0f0f0;
        }

        .node-name {
          flex: 1;
          padding: 4px 8px;
          font-size: 0.95rem;
          color: #333;
          cursor: text;
          border-radius: 4px;
          word-break: break-word;
          min-width: 0;
        }

        .node-name:hover {
          background: #f5f5f5;
        }

        .node-input {
          flex: 1;
          padding: 6px 10px;
          font-size: 16px;
          border: 2px solid #667eea;
          border-radius: 6px;
          outline: none;
          background: white;
          min-width: 0;
        }

        .node-actions {
          display: flex;
          gap: 4px;
          opacity: 0;
          transition: opacity 0.2s;
          flex-shrink: 0;
        }

        .node-row:hover .node-actions {
          opacity: 1;
        }

        .action-btn {
          background: none;
          border: none;
          cursor: pointer;
          font-size: 14px;
          padding: 4px 8px;
          border-radius: 4px;
          transition: background 0.2s;
          -webkit-tap-highlight-color: transparent;
        }

        .action-btn:hover {
          background: #f0f0f0;
        }

        .edit-btn:hover {
          background: #dbeafe;
        }

        .add-btn:hover {
          background: #d1fae5;
        }

        .sibling-btn:hover {
          background: #fef3c7;
        }

        .delete-btn:hover {
          background: #fee2e2;
        }

        .children {
          border-left: 2px solid #e5e5e5;
          margin-left: 12px;
          padding-left: 8px;
        }

        /* スマホ用 */
        @media (max-width: 768px) {
          .tree-node {
            margin-left: 0 !important;
          }
          
          .node-row {
            padding: 10px;
            flex-wrap: wrap;
          }
          
          .node-name {
            font-size: 0.9rem;
            padding: 4px 6px;
          }
          
          .node-input {
            font-size: 16px;
            padding: 8px;
          }
          
          .node-actions {
            opacity: 1;
            gap: 2px;
          }
          
          .action-btn {
            padding: 6px;
            font-size: 16px;
          }
          
          .children {
            margin-left: 8px;
            padding-left: 6px;
          }
          
          .expand-btn {
            width: 32px;
            height: 32px;
            font-size: 12px;
          }
        }

        /* 小さいスマホ用 */
        @media (max-width: 480px) {
          .node-row {
            padding: 8px;
          }
          
          .node-name {
            font-size: 0.85rem;
          }
          
          .action-btn {
            padding: 5px;
            font-size: 14px;
          }
          
          .children {
            margin-left: 6px;
            padding-left: 4px;
          }
        }

        /* タッチデバイス用 */
        @media (hover: none) {
          .node-actions {
            opacity: 1;
          }
          
          .action-btn:hover,
          .expand-btn:hover,
          .node-name:hover {
            background: transparent;
          }
          
          .action-btn:active {
            background: #f0f0f0;
          }
        }
      `}</style>
    </div>
  )
}

